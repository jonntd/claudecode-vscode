/**
 * ToolRenderersWeb —— 工具渲染注册表的 Web/Agent 系工具类（pretty.js 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   uo  @266873  渲染基类（header/body/renderInput/renderOutput/toOutputContent/toolDescription）
 *   WEe @266991  AgentOutputTool（body 恒 null）
 *   UEe @266997  Artifact（NN/l$e 提取 artifact URL）
 *   GEe @267514  AskUserQuestion（body 状态机 J7n/X7n/t9n + c9n/d9n/bse；u9n 交互权限 UI 为占位）
 *   ZEe @268044  TaskOutput（wj 剥离 ANSI/OSC 转义序列）
 *   QEe @268255  fallback①：mcp__claude-in-chrome__* 渲染器（$Et @269668 判定）
 *   iW  @268538  ExitPlanMode（Vk 常量；plan 评论 U5 样式）
 *   cIe @269172  fallback②：MCP 工具（sW 判定；sIe/aIe 拆名 + lIe 人性化）
 *   uIe @269257  SandboxNetworkAccess
 *   hIe @269283  Search
 *   pIe @269322  SendUserFile（B$ 常量；T9n 归一 files；R9n 未送达检测）
 *   fIe @269373  Skill
 *   mIe @269418  Agent（prompt 可点击打开）
 *   bIe @269506  TodoWrite（JEt/N9n 复选框列表）
 *   vIe @269522  ToolSearch（hidden = true 整卡隐藏）
 *   Sse @269548  fallback③：通用
 *   _Ie @269555  WebFetch（Nm URL 校验）
 *   yIe @269598  WebSearch
 *   Eg  @269634  注册表工厂（每次调用 new，name==="Task"→"Agent" 别名）
 *
 * 辅助：nA@266989  NEt/tA/dy/cy@266832-266862  Er@266865  Mb@265999  aa@266002
 *       ca@186724(内容项包装类)  wj/jy/BKt@191735-191742  Nm@190244  NN/l$e/Bqt/a$e@190254-190270
 *       rc@178316  Lt/KWt@178733-178740  Nh@185650  V$@188104  HUe/WUe/Dpe@188199-188222
 *       yoe@254603  Ere/L4n/T4n/R4n@265397-265440  T9n@269277  W5/jEe/Kw/H5@267260-267281
 *       GEe 答案重构：vse/HEt/Q7n@267360-267376  Y7n@267316  X7n@267342  J7n@267388
 *       n9n/e9n/WEt/t9n@267407-267422  i9n/o9n@267452-267472  r9n@267474  gse@267490
 *       FEt@267487  s9n/a9n/l9n@267495-267508  QEe 分支：XEe/YEe@268434-268437  VEt@268458
 *       m9n@268687  yse@268746  nW@268634  g9n@268639  b9n@268652  v9n@268661
 *       cIe：I9n@269138  L9n/QEt@269139-269160  k9n@269537  bIe：B7/gIe@269460-269463  N9n@269465
 *       图标：Tb@254772(ChevronDown)  j1@254824(ChevronUp)  eu@254951(XMark)
 *       常量：Vk/sc/bN/$k/B$/Uy@8909-8916  mN/gN/O$@186353-186357  e8/E$t/I$t/wWe@186303-186307
 *       BEt/KEe/zEt/K7n/G7n/Z7n/qEe/OEt@267297-267314  iIe@269504（未使用于本组，属 Glob/Grep）
 *
 * CSS 模块：Ft(ZUQaOA @266819)、HEe(mLrg7g @266861)、ui(qlaBag @267292)、YEe(DU_5JQ @268437)、
 *           gIe(FvGYOg @269461) 未入 styles.ts，本地内联；Vo=planPreview、U5=stylesU90l1A、
 *           rA=stylesxheXVQ 从 styles.ts import。
 * hooks 语义：G=useRef  B=useState  Z=useEffect  Dt=useSignals  m/k=createElement  me/na=Fragment
 */

import { Fragment, forwardRef, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { HostContext } from "./MessageRow";
import { MarkdownIc as IcMarkdown } from "./MarkdownRenderer";
// TODO: ToolCard.tsx:56 的 ToolRenderer 目前未导出（仅导出 ToolUseContent/ToolCard），
// 整合时改回：import type { ToolRenderer } from "./ToolCard"，并删除下方本地 interface。
import type { ToolUseContent } from "./ToolCard";

declare function useSignals(): void;

/* ------------------------------------------------------------------ */
/* 类型（宽松 interface + TODO）                                        */
/* ------------------------------------------------------------------ */

/** 工具 input —— 原版为任意 JSON 对象，宽松化。注：须为 any（而非 Record<string,unknown>），
 *  否则类方法参数无法通过 ToolRenderer 属性签名对 unknown 的逆变检查（strictFunctionTypes）。
 *  TODO: 按工具补精确 schema */
type ToolInput = any;
/** body 第 4 参 —— 原版未类型化 */
type ToolProgress = unknown;
/** body 第 5 参 extras（O9n @269697 传入的四字段） */
type ToolExtras = {
  interruptedByShutdown?: any;
  toolDenialUnanswered?: any;
  toolUseResult?: any;
  questionReplay?: any;
};

/** 与 ToolCard.tsx:56 相同形状的本地副本（ToolCard 未导出该 interface，见顶部 TODO） */
interface ToolRenderer {
  name: string;
  header: (ctx: HostContext, input: unknown) => ReactNode;
  body: (
    ctx: HostContext,
    input: unknown,
    result: unknown,
    progress: unknown,
    extras: ToolExtras,
  ) => ReactNode;
}

/** fileOpener 宽松接口（MessageRow.HostContext 仅声明 open；openContent 为 host 侧方法） */
interface FileOpener {
  open: (path: string, loc?: unknown) => void;
  openContent: (content: string, title: string, plainText?: boolean) => void;
}
export function fileOpenerOf(ctx: HostContext): FileOpener {
  return ctx.fileOpener as unknown as FileOpener;
}
/** host.renderContent @270148 = Ke(z7, { content, context }) */
function hostRenderContent(ctx: HostContext, item: unknown): ReactNode {
  const fn = (ctx as { renderContent?: (item: unknown) => ReactNode }).renderContent;
  return fn ? fn(item) : null;
}

/* ------------------------------------------------------------------ */
/* 样式模块                                                            */
/* ------------------------------------------------------------------ */

/** Ft @266819（toolCard 模块 ZUQaOA —— styles.ts 未收录，本地内联） */
const Ft = {
  root: "root_ZUQaOA",
  toolSummary: "toolSummary_ZUQaOA",
  toolNameText: "toolNameText_ZUQaOA",
  toolNameTextSecondary: "toolNameTextSecondary_ZUQaOA",
  toolNameTextSecondaryPlaintext: "toolNameTextSecondaryPlaintext_ZUQaOA",
  toolBody: "toolBody_ZUQaOA",
  toolBodyPlainText: "toolBodyPlainText_ZUQaOA",
  toolBodyGrid: "toolBodyGrid_ZUQaOA",
  toolBodyRow: "toolBodyRow_ZUQaOA",
  toolBodyRowLabel: "toolBodyRowLabel_ZUQaOA",
  toolBodyRowContent: "toolBodyRowContent_ZUQaOA",
  toolBodyRowContent_disableClipping: "toolBodyRowContent_disableClipping_ZUQaOA",
} as const;

/** HEe @266861（mLrg7g —— styles.ts 未收录，本地内联） */
const HEe = { secondaryLine: "secondaryLine_mLrg7g", content: "content_mLrg7g" } as const;

/** ui @267292（权限卡 qlaBag —— styles.ts 未收录，本地内联；PermissionCard.tsx 同款） */
const ui = {
  permissionRequestContainer: "permissionRequestContainer_qlaBag",
  permissionRequestContainerBackground: "permissionRequestContainerBackground_qlaBag",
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

/** YEe @268437（DU_5JQ —— styles.ts 未收录，本地内联） */
const YEe = { tabLink: "tabLink_DU_5JQ", screenshotContainer: "screenshotContainer_DU_5JQ" } as const;

/** gIe @269461（FvGYOg —— styles.ts 未收录，本地内联） */
const gIe = { checkbox: "checkbox_FvGYOg" } as const;

/** Vo @267292 —— AskUserQuestion 样式 = styles.ts planPreview（hONcXw） */
import {
  planPreview as Vo,
  stylesU90l1A as U5,
  stylesxheXVQ as rA,
  stylesvRjSkQ,
  stylesq4zSJA,
  stylesYKLzCw,
} from "../styles";

/* ------------------------------------------------------------------ */
/* 预览/问询交互子系统（VEt @268458 + u9n @267677 全量还原）             */
/* ------------------------------------------------------------------ */

/** hm @255478 —— 预览弹层样式模块（vRjSkQ；styles.ts 收录） */
const hm = stylesvRjSkQ;

/** CR @255588 —— 弹层焦点注册（Ioe/dH 发射器子系统的行为等价实现：
 *  打开期间把 ref 注册进弹层栈，供 SR() 判定“当前焦点在弹层内”。） */
const overlayRegistry: Array<{ ref: React.RefObject<HTMLElement | null> }> = [];
function CR(ref: React.RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const entry = { ref };
    overlayRegistry.push(entry);
    return () => {
      const index = overlayRegistry.indexOf(entry);
      if (index !== -1) overlayRegistry.splice(index, 1);
    };
  }, [ref, active]);
}
/** SR @255618 —— 焦点是否位于任一弹层/对话框内 */
function SR(): boolean {
  const active = document.activeElement?.closest('[role="dialog"]');
  if (active !== undefined && active !== null) return true;
  for (const { ref } of overlayRegistry) {
    const el = ref.current;
    if (el && el.contains(document.activeElement)) return true;
  }
  return false;
}
/** Z_ @255554 —— 文档焦点判定 */
function Z_(): boolean {
  return document.hasFocus();
}
/** L0 @190692 —— 可键入元素判定（input/textarea/contentEditable） */
function L0(e: Element | null): boolean {
  if (!e) return false;
  if (e.tagName === "INPUT" || e.tagName === "TEXTAREA") return true;
  return (e as HTMLElement).isContentEditable === true;
}
/** _se @268006 —— 聚焦首个选项行（radio/checkbox） */
function _se(e: HTMLElement, focus: (el: HTMLElement) => void = (n) => n.focus()): boolean {
  const first = e.querySelector('[role="radio"], [role="checkbox"]');
  if (!first) return false;
  focus(first as HTMLElement);
  return document.activeElement === first;
}
/** $Ee @267266 —— 滚动容器溢出检测（showTop/showBottom） */
function $Ee(ref: React.RefObject<HTMLDivElement | null>): { showTop: boolean; showBottom: boolean } {
  const [state, setState] = useState({ showTop: false, showBottom: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      setState({ showTop: scrollTop > 0, showBottom: scrollTop + clientHeight < scrollHeight - 1 });
    };
    update();
    el.addEventListener("scroll", update);
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [ref]);
  return state;
}
/* Nh @185650 —— 谓词命中计数（原体实现见本文件下方 Nh） */

/** VEt @268458 —— 截图缩略图预览（缩略图点击 → createPortal 放大遮罩；Esc 关闭） */
function VEt({ label, dataUrl }: { label: string; dataUrl: string }): ReactNode {
  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  CR(containerRef, open);
  const thumbnailRef = useRef<HTMLDivElement | null>(null);
  const openPreview = () => setOpen(true);
  const closePreview = useCallbackRef(() => setOpen(false));
  // 仅遮罩自身点击才关闭（冒泡自图片时不关）
  const onOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) closePreview();
  };
  useEffect(() => {
    if (!open) return;
    const restoreRef = thumbnailRef.current;
    closeButtonRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        closePreview();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      restoreRef?.focus({ preventScroll: true });
    };
  }, [open, closePreview]);
  return (
    <>
      <div
        ref={thumbnailRef}
        className={hm.thumbnailAttachment}
        {...tA(openPreview)}
        title={label}
      >
        <img src={dataUrl} alt={label} className={hm.thumbnail} />
      </div>
      {open &&
        createPortal(
          <div className={hm.previewOverlay} onClick={onOverlayClick}>
            <div
              ref={containerRef}
              className={hm.previewContainer}
              role="dialog"
              aria-label={label}
              tabIndex={-1}
            >
              <img src={dataUrl} alt={label} className={hm.previewImage} />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closePreview}
                className={hm.previewCloseButton}
                title="Close preview (Esc)"
              >
                <Eu className={hm.previewCloseIcon} />
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
/** ut 等价 —— 恒定回调包装（useCallback 空依赖） */
function useCallbackRef(fn: () => void): () => void {
  const ref = useRef(fn);
  ref.current = fn;
  return useRef(() => ref.current()).current;
}

/** pse @267077 —— ContentEditableInput 样式（q4zSJA；styles.ts 收录） */
const pse = stylesq4zSJA;
/** B5 @267043 —— contentEditable=plaintext-only 支持探测 */
const B5 = (() => {
  if (typeof document === "undefined") return true;
  try {
    const probe = document.createElement("div");
    probe.contentEditable = "plaintext-only";
    return probe.contentEditable === "plaintext-only";
  } catch {
    return false;
  }
})();
/** z5 @267088 —— 以 text 节点替换选区并派发 input（Shift+Enter/粘贴降级用） */
function z5(el: HTMLElement, text: string): boolean {
  const normalized = text.replace(/\r\n?/g, "\n");
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const range = selection.getRangeAt(0);
  if (!el.contains(range.commonAncestorContainer)) return false;
  range.deleteContents();
  const node = document.createTextNode(normalized);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: normalized }));
  return true;
}
/** JH @267100 —— ContentEditableInput（plaintext-only；降级 Shift+Enter/粘贴注入） */
const ContentEditableInput = forwardRef<
  HTMLElement,
  {
    value: string;
    onChange: (value: string) => void;
    onKeyDown?: (event: React.KeyboardEvent) => void;
    placeholder?: string;
    className?: string;
    autoFocus?: boolean;
  }
>(function ContentEditableInput(
  { value, onChange, onKeyDown, placeholder, className, autoFocus },
  forwardedRef,
) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  // 外部 ref（RefObject 或回调）+ 内部 ref 双写
  const setRef = (el: HTMLDivElement | null) => {
    innerRef.current = el;
    if (typeof forwardedRef === "function") forwardedRef(el);
    else if (forwardedRef !== null && typeof forwardedRef === "object")
      (forwardedRef as { current: HTMLElement | null }).current = el;
  };
  useEffect(() => {
    const el = innerRef.current;
    if (el && (el.textContent || "") !== value) el.textContent = value;
  }, [value]);
  useEffect(() => {
    if (autoFocus && innerRef.current) innerRef.current.focus();
  }, [autoFocus]);
  const onInput = () => {
    onChange(innerRef.current?.textContent || "");
  };
  const onKeyDownInner = (event: React.KeyboardEvent) => {
    if (!B5 && event.key === "Enter" && event.shiftKey && !(event.nativeEvent as KeyboardEvent).isComposing) {
      event.preventDefault();
      event.stopPropagation();
      if (innerRef.current) z5(innerRef.current, "\n");
      return;
    }
    onKeyDown?.(event);
  };
  const onPaste = (event: React.ClipboardEvent) => {
    if (B5) return;
    const text = event.clipboardData?.getData("text/plain");
    if (text) {
      event.preventDefault();
      if (innerRef.current) z5(innerRef.current, text);
    }
  };
  return (
    <div className={`${pse.wrapper} ${className || ""}`}>
      {!value && (
        <div className={pse.placeholder} aria-hidden="true">
          {placeholder}
        </div>
      )}
      <div
        ref={setRef}
        className={pse.input}
        contentEditable={"plaintext-only" as unknown as boolean}
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder}
        onInput={onInput}
        onKeyDown={onKeyDownInner}
        onPaste={onPaste}
        spellCheck={false}
        suppressContentEditableWarning={true}
      />
    </div>
  );
});

/** za=PEt @267188 —— 图标按钮（fse=YKLzCw 已从 stylesYKLzCw 引入？此处本地 16/20 两档） */
const fse = stylesYKLzCw;
const IconButtonZa = forwardRef<
  HTMLButtonElement,
  {
    onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
    ariaLabel: string;
    children?: ReactNode;
    iconSize?: number;
    title?: string;
    disabled?: boolean;
    ariaExpanded?: boolean;
  }
>(function IconButtonZa({ onClick, ariaLabel, children, iconSize, title, disabled, ariaExpanded }, ref) {
  const sizeClass = iconSize === 16 ? fse.iconButton16 : fse.iconButton20;
  return (
    <button
      ref={ref}
      type="button"
      className={`${fse.iconButton} ${sizeClass}`}
      onClick={onClick}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      disabled={disabled}
      aria-expanded={ariaExpanded}
    >
      {children}
    </button>
  );
});
/** Lc @267214 —— 关闭按钮（PEt + eu=XMark；本文件 XMarkIcon 已还原） */
const CloseButtonLc = forwardRef<HTMLButtonElement, { onClick?: () => void }>(function CloseButtonLc(
  { onClick },
  ref,
) {
  return (
    <IconButtonZa ref={ref} onClick={onClick} ariaLabel="Close">
      <Eu />
    </IconButtonZa>
  );
});
/** mse @267222 —— 折叠按钮（fold.onToggle + folded 箭头方向） */
function FoldButton(
  { fold }: { fold: { folded: boolean; onToggle: () => void } },
  ref: React.Ref<HTMLButtonElement>,
): ReactNode {
  return (
    <IconButtonZa
      ref={ref}
      onClick={fold.onToggle}
      ariaLabel={fold.folded ? "Expand" : "Collapse"}
      ariaExpanded={!fold.folded}
    >
      {fold.folded ? <J1 /> : <Tb />}
    </IconButtonZa>
  );
}
const mse = forwardRef(FoldButton);
const Mse = mse; // JSX 大写别名（小写符号在 JSX 中会被当作内建元素）

/** UEt @267667 —— 问题标题行 */
function QuestionHeader({ question }: { question: string }): ReactNode {
  return (
    <div className={Vo.questionHeader}>
      <span className={Vo.questionTextLarge}>{question}</span>
    </div>
  );
}

/** bse @267680 —— 选项行（radio/checkbox + 确认/高亮/只读/置灰态） */
function OptionRow({
  multiSelect,
  label,
  description,
  selected,
  dimmed = false,
  confirming = false,
  highlighted = false,
  describedBy,
  onSelect,
  onHighlight,
  onHover,
  onHoverEnd,
  children,
}: {
  multiSelect: boolean;
  label: string;
  description?: string;
  selected: boolean;
  dimmed?: boolean;
  confirming?: boolean;
  highlighted?: boolean;
  describedBy?: string;
  onSelect?: () => void;
  onHighlight?: () => void;
  onHover?: () => void;
  onHoverEnd?: () => void;
  children?: ReactNode;
}): ReactNode {
  const readOnly = onSelect === undefined;
  return (
    <div
      className={`${Vo.option} ${confirming ? Vo.optionConfirming : ""} ${readOnly ? Vo.optionReadOnly : ""} ${dimmed ? Vo.optionDimmed : ""} ${highlighted ? Vo.optionHighlighted : ""}`}
      tabIndex={readOnly ? undefined : 0}
      role={multiSelect ? "checkbox" : "radio"}
      aria-checked={selected}
      aria-disabled={readOnly ? true : undefined}
      aria-describedby={describedBy}
      onClick={onSelect}
      onMouseEnter={onHover}
      onMouseLeave={onHoverEnd}
      onFocus={onHighlight}
      onKeyDown={
        onSelect &&
        ((event: React.KeyboardEvent) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (event.repeat) return;
            onSelect();
          }
        })
      }
    >
      <div className={Vo.optionCheckbox}>
        {multiSelect ? (
          <div className={`${Vo.checkbox} ${selected ? Vo.checkboxChecked : ""}`}>
            {selected && (
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path
                  d="M2 6L5 9L10 3"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>
        ) : (
          <div className={`${Vo.radio} ${selected ? Vo.radioChecked : ""}`}>
            {selected && <div className={Vo.radioDot} />}
          </div>
        )}
      </div>
      <div className={Vo.optionContent}>
        <div className={Vo.optionLabel}>{label}</div>
        {description && <div className={Vo.optionDescription}>{description}</div>}
        {children}
      </div>
    </div>
  );
}

/** u9n @267677 —— AskUserQuestion 交互式权限 UI（导航 tab / 选项 / Other 输入 /
 *  预览面板 + 键盘导航 + 折叠门控；U9n 为 JSX 大写别名） */
function u9n({
  context,
  input,
  onInputChange,
  options,
}: {
  context: HostContext;
  input: any;
  onInputChange: (value: unknown) => void;
  options?: { fold: { folded: boolean; onToggle: () => void; foldButtonRef?: React.Ref<HTMLButtonElement> }; onClose?: () => void; logEvent?: (name: string, data?: Record<string, unknown>) => void };
}): ReactNode {
  const [questionIndex, setQuestionIndex] = useState(0);
  // 初始选中集：input.answers 逗号串还原
  const [selections, setSelections] = useState<Record<string, Set<string>>>(() => {
    const initial: Record<string, Set<string>> = {};
    if (input.answers && input.questions) {
      for (const question of input.questions) {
        const answer = input.answers[question.question];
        initial[question.question] = new Set(answer ? answer.split(", ") : []);
      }
    } else if (input.questions) {
      for (const question of input.questions) initial[question.question] = new Set();
    }
    return initial;
  });
  const [otherText, setOtherText] = useState<Record<string, string>>({});
  const otherInputRef = useRef<HTMLElement | null>(null);
  const [otherFocused, setOtherFocused] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ question: number; row: number } | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(hoverTimerRef.current), [questionIndex]);
  const describedById = useId();
  const optionsRef = useRef<HTMLDivElement | null>(null);
  const keyboardScopeRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { showTop, showBottom } = $Ee(containerRef);
  const folded = options?.fold.folded ?? false;
  // 渲染后自动聚焦首个选项（弹层打开且焦点尚未落在可键入元素时）
  useEffect(() => {
    const el = optionsRef.current;
    const active = document.activeElement;
    if (!el || SR() || !Z_() || (active !== null && L0(active) && (active as HTMLElement).checkVisibility?.()))
      return;
    _se(el);
  }, [questionIndex]);
  // 键盘导航：左右切问题；上下在选项间移动焦点；引擎自有区放行
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (otherFocused || folded) return;
    if (event.target instanceof Node && keyboardScopeRef.current?.contains(event.target)) {
      const modifier = event.metaKey || event.ctrlKey || event.altKey;
      if (event.key !== "Escape" && !modifier) event.stopPropagation();
      return;
    }
    if (!input.questions) return;
    if (event.key === "ArrowLeft" && questionIndex > 0) {
      setQuestionIndex((prev) => prev - 1);
      event.stopPropagation();
    } else if (event.key === "ArrowRight" && questionIndex < input.questions.length - 1) {
      setQuestionIndex((prev) => prev + 1);
      event.stopPropagation();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const el = optionsRef.current;
      if (!el) return;
      const rows = Array.from(el.querySelectorAll('[role="radio"], [role="checkbox"]')) as HTMLElement[];
      if (rows.length === 0) return;
      const currentIndex = rows.findIndex((row) => row === document.activeElement);
      const nextIndex =
        event.key === "ArrowUp"
          ? currentIndex <= 0
            ? rows.length - 1
            : currentIndex - 1
          : currentIndex >= rows.length - 1
            ? 0
            : currentIndex + 1;
      rows[nextIndex]?.focus();
      event.preventDefault();
      event.stopPropagation();
    }
  };
  // 选中集变化 → 汇总 answers 回写（Other 附加自由文本）
  useEffect(() => {
    if (!input.questions) return;
    const answers: Record<string, string> = {};
    for (const question of input.questions) {
      const selected = selections[question.question];
      if (selected && selected.size > 0) {
        const picked = Array.from(selected);
        if (picked.includes("Other") && otherText[question.question]) {
          const merged = picked.filter((label) => label !== "Other");
          merged.push(otherText[question.question]);
          answers[question.question] = merged.join(", ");
        } else {
          answers[question.question] = picked.join(", ");
        }
      }
    }
    onInputChange({ questions: input.questions, answers });
  }, [selections, otherText, input.questions, onInputChange]);
  // 选中/取消一个选项（单选自动进下一题 + confirming 动画；Other 聚焦输入）
  const toggle = (questionText: string, label: string) => {
    const question = input.questions?.find((q: any) => q.question === questionText);
    if (!question) return;
    setSelections((prev) => {
      const next = { ...prev };
      const current = new Set(prev[questionText] || []);
      if (question.multiSelect) {
        if (current.has(label)) current.delete(label);
        else if ((current.add(label), label === "Other"))
          setTimeout(() => otherInputRef.current?.focus(), 0);
      } else if ((current.clear(), current.add(label), label === "Other")) {
        setTimeout(() => otherInputRef.current?.focus(), 0);
      } else if (confirming === null && input.questions && questionIndex < input.questions.length - 1) {
        setConfirming(label);
        setTimeout(() => {
          setConfirming(null);
          setQuestionIndex(questionIndex + 1);
        }, 300);
      }
      next[questionText] = current;
      return next;
    });
  };
  const setOther = (questionText: string, value: string) => {
    setOtherText((prev) => ({ ...prev, [questionText]: value }));
  };
  // 首个带预览的问题展示打点（每题一次）
  const seenPreviewRef = useRef(new Set<number>());
  const logEvent = options?.logEvent;
  useEffect(() => {
    const question = input.questions?.[questionIndex];
    if (folded || !question || seenPreviewRef.current.has(questionIndex)) return;
    const previewCount = Nh(question.options, (option: any) => gse(option) !== undefined);
    if (question.multiSelect || previewCount === 0) return;
    seenPreviewRef.current.add(questionIndex);
    logEvent?.("question_preview_shown", { option_count: question.options.length, preview_count: previewCount });
  }, [input.questions, questionIndex, folded, logEvent]);
  if (!input.questions)
    return <div className={ui.permissionRequestHeader}>No questions provided</div>;
  const question = input.questions[questionIndex];
  if (!question) return null;
  const isSelected = (label: string) => selections[question.question]?.has(label) || false;
  const hasPreviews = !question.multiSelect && question.options.some((option: any) => gse(option) !== undefined);
  const previewRow =
    !hasPreviews || folded
      ? -1
      : preview !== null && preview.question === questionIndex
        ? preview.row
        : 0;
  const otherRowIndex = question.options.length;
  const previewLabel = previewRow === otherRowIndex ? "Other" : question.options[previewRow]?.label;
  const previewText = gse(question.options[previewRow]);
  const previewLines = Math.max(
    3,
    ...question.options.map((option: any) => (gse(option)?.replace(/\n+$/, "").split("\n").length ?? 0) + 1),
  );
  const clearHoverTimer = hasPreviews ? () => clearTimeout(hoverTimerRef.current) : undefined;
  const makeOnHighlight = (row: number) =>
    hasPreviews
      ? () => {
          clearTimeout(hoverTimerRef.current);
          setPreview({ question: questionIndex, row });
        }
      : undefined;
  const makeOnHover = (row: number) =>
    hasPreviews
      ? () => {
          clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = setTimeout(setPreview, s9n, { question: questionIndex, row });
        }
      : undefined;
  return (
    <div className={hasPreviews ? Vo.withPreview : undefined} onKeyDown={onKeyDown}>
      {/* 导航条：问题 tab + 折叠按钮 + 关闭 */}
      <div className={`${Vo.navigationBar} ${folded ? Vo.navigationBarFolded : ""}`}>
        {input.questions.map((q: any, index: number) => {
          const active = index === questionIndex;
          const answered = (selections[q.question]?.size ?? 0) > 0;
          return (
            <button
              key={index}
              className={`${Vo.navTab} ${active ? Vo.navTabActive : ""} ${answered ? Vo.navTabAnswered : ""}`}
              onClick={() => {
                setQuestionIndex(index);
                if (folded) options?.fold.onToggle();
              }}
            >
              <span className={Vo.navTabLabel}>{q.header}</span>
            </button>
          );
        })}
        <div className={Vo.navSpacer} />
        {options && <Mse ref={options.fold.foldButtonRef} fold={options.fold} />}
        <CloseButtonLc onClick={() => options?.onClose?.()} />
      </div>
      {/* 问题块：标题 + 选项列表（含 Other 输入） */}
      <div
        ref={containerRef}
        className={`${Vo.questionsContainer} ${folded ? Vo.questionsContainerFolded : ""} ${showTop ? Vo.questionsContainerOverflowTop : ""} ${showBottom ? Vo.questionsContainerOverflowBottom : ""}`}
      >
        <div key={questionIndex} className={Vo.questionBlock}>
          <QuestionHeader question={question.question} />
          <div ref={optionsRef} className={Vo.optionsContainer}>
            {question.options.map((option: any, index: number) => (
              <OptionRow
                key={index}
                multiSelect={question.multiSelect}
                label={option.label}
                description={option.description}
                selected={isSelected(option.label)}
                confirming={confirming === option.label}
                highlighted={previewRow === index}
                describedBy={previewRow === index ? describedById : undefined}
                onSelect={() => toggle(question.question, option.label)}
                onHighlight={makeOnHighlight(index)}
                onHover={makeOnHover(index)}
                onHoverEnd={clearHoverTimer}
              />
            ))}
            <OptionRow
              multiSelect={question.multiSelect}
              label="Other"
              selected={isSelected("Other")}
              confirming={confirming === "Other"}
              highlighted={previewRow === otherRowIndex}
              describedBy={previewRow === otherRowIndex ? describedById : undefined}
              onSelect={() => toggle(question.question, "Other")}
              onHighlight={makeOnHighlight(otherRowIndex)}
              onHover={makeOnHover(otherRowIndex)}
              onHoverEnd={clearHoverTimer}
            >
              {isSelected("Other") && (
                <div
                  onFocus={() => setOtherFocused(true)}
                  onBlur={() => setOtherFocused(false)}
                  onClick={(e) => e.stopPropagation()}
                >
                  <ContentEditableInput
                    ref={otherInputRef}
                    className={Vo.otherInput}
                    placeholder="Type your answer…"
                    value={otherText[question.question] || ""}
                    onChange={(value) => setOther(question.question, value)}
                    onKeyDown={(event) => {
                      if (!event.metaKey && !event.ctrlKey) event.stopPropagation();
                      if (event.key === "Enter" && !event.shiftKey) {
                        if ((event.nativeEvent as KeyboardEvent).isComposing) return;
                        event.preventDefault();
                        if (input.questions && questionIndex < input.questions.length - 1)
                          setQuestionIndex(questionIndex + 1);
                      }
                    }}
                  />
                </div>
              )}
            </OptionRow>
          </div>
        </div>
      </div>
      {/* 预览面板（首个选项的 preview 围栏文本） */}
      {previewRow !== -1 && (
        <div
          ref={(el) => {
            keyboardScopeRef.current = el;
            el?.style.setProperty("--preview-lines", String(previewLines));
          }}
          id={describedById}
          className={Vo.previewPane}
          role="region"
          aria-label={`Preview: ${previewLabel ?? ""}`}
          tabIndex={-1}
        >
          <div className={Vo.previewCaption} aria-hidden={true}>
            {previewLabel}
          </div>
          {previewText === undefined ? (
            <div className={Vo.previewEmpty}>No preview for this option</div>
          ) : (
            <div className={Vo.previewBody}>
              <IcMarkdown content={l9n(previewText)} context={context} links="text" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
const U9n = u9n; // JSX 大写别名（小写符号在 JSX 中会被当作内建元素）

/* ------------------------------------------------------------------ */
/* 通用辅助                                                            */
/* ------------------------------------------------------------------ */

/** Mb @265999 —— 阻止默认 + 冒泡 */
function Mb(e: { preventDefault(): void; stopPropagation(): void }) {
  e.preventDefault();
  e.stopPropagation();
}

/** NEt @266832 —— 可点击容器的键盘/鼠标激活 props */
function NEt(e: (() => void) | undefined | null) {
  if (!e) return {};
  return {
    tabIndex: 0,
    onClick: (t: React.MouseEvent<HTMLElement>) => {
      const { currentTarget: n, target: i } = t;
      if (!(i instanceof Element) || !n.contains(i)) return;
      const o = i.closest('button, [role="button"], a[href]');
      if (o !== null && o !== n && n.contains(o)) return;
      e();
    },
    onKeyDown: (t: React.KeyboardEvent<HTMLElement>) => {
      if (t.target !== t.currentTarget) return;
      if (t.key === "Enter" || t.key === " ") {
        t.preventDefault();
        if (!t.repeat) e();
      }
    },
    style: { cursor: "pointer" },
  };
}

/** cy @266857 —— 打开全文提示文案 */
const cy = "Press Enter to open the full text in an editor tab";

/** dy @266860 —— aria-description + NEt 组合 */
function dy(e: (() => void) | undefined | null, t: string) {
  if (!e) return {};
  return { "aria-description": t, ...NEt(e) };
}

/** tA @266845 —— role=button + NEt 组合 */
function tA(e: (() => void) | undefined | null, t?: string) {
  if (!e) return {};
  return {
    role: "button",
    ...(t !== undefined && { "aria-label": t }),
    ...NEt(e),
  };
}

/** Er @266865 —— 副行容器（可点击折叠/打开） */
function Er({
  children,
  onClick,
  expanded,
}: {
  children?: ReactNode;
  onClick?: () => void;
  expanded?: boolean;
}): ReactNode {
  return (
    <div className={HEe.secondaryLine} aria-expanded={expanded} {...tA(onClick)}>
      <span className={HEe.content}>{children}</span>
    </div>
  );
}

/** aa @266002 —— 文件链接（a[href="#"]，点击执行 onAction） */
const aa = ({
  onAction,
  className,
  style,
  children,
}: {
  onAction: () => void;
  className?: string;
  style?: React.CSSProperties;
  children?: ReactNode;
}): ReactNode => (
  <a
    href="#"
    className={className}
    style={style}
    onClick={(o) => {
      Mb(o);
      onAction();
    }}
  >
    {children}
  </a>
);
const Aa = aa; // JSX 大写别名（规则：小写符号在 JSX 中会被当作内建元素）

/** nA @266989 —— 超长内容判定（>250 字符或 >3 行 → 可在编辑器打开） */
function nA(e: string): boolean {
  return e.length > 250 || e.split("\n").length > 3;
}

/** ca @186724 —— 内容项包装类（content/partial/signals/revision…完整类待还原；
 *  uo.renderOutput 仅需 new ca(result) 包一层后交 host.renderContent） */
class ca {
  content: unknown;
  partial: boolean;
  narrationHint?: unknown;
  constructor(e: unknown, t = false) {
    this.content = e;
    this.partial = t;
  }
}

/** rc @178316 —— 单复数 */
export function rc(e: number, t: string, n: string = t + "s"): string {
  return e === 1 ? t : n;
}

/** Lt @178734 —— 剥离双向控制字符（KWt @178733） */
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
function Lt(e: string): string {
  return e.replace(KWt, (n) =>
    `\\u${n.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
  );
}

/** Nh @185650 —— 计数谓词命中数 */
function Nh(e: readonly unknown[], t: (x: unknown) => boolean): number {
  let n = 0;
  for (const i of e) n += +!!t(i);
  return n;
}

/** yoe @254603 —— tool_reference 判定 */
function yoe(e: unknown): boolean {
  return typeof e === "object" && e !== null && "type" in e && (e as { type: unknown }).type === "tool_reference";
}

/** BKt @191735 + jy @191739 —— 剥离 ANSI/OSC 转义序列 */
const BKt = new RegExp(
  "(?:\\u001B\\[|\\u009B)[0-9:;<=>?]*[ -/]*[@-~]|\\u001B\\][^\\u0007\\u001B]*(?:\\u0007|\\u001B\\\\)|\\u001B[()*+][0-~]|\\u001B[@-Z\\\\^_0-9=>c]",
  "g",
);
function jy(e: string): string {
  return e.replace(BKt, "");
}

/** wj @191742 —— 工具结果文本去转义 */
function wj(e: any): any {
  if (typeof e.content === "string") return { ...e, content: jy(e.content) };
  if (Array.isArray(e.content))
    return {
      ...e,
      content: e.content.map((t: any) => (t.type === "text" ? { ...t, text: jy(t.text) } : t)),
    };
  return e;
}

/** Nm @190244 —— http/https URL 校验 */
function Nm(e: string | undefined): string | undefined {
  if (!e) return;
  try {
    const t = new URL(e);
    if (t.protocol === "http:" || t.protocol === "https:") return e;
    return;
  } catch {
    return;
  }
  // TS 控制流认为 try/catch 后可达，补显式 return（原版无此行）
  return;
}

/* ------------------------------------------------------------------ */
/* Artifact（UEe）辅助                                                 */
/* ------------------------------------------------------------------ */

const Yk = "Artifact"; // @190254
const a$e = "Opened the Artifact at http"; // @190255
const Bqt = [
  "Published ",
  "Created a new Artifact at http",
  "An earlier attempt of this call already created the Artifact at http",
  a$e,
]; // @190256-190261

/** l$e @190263 —— 结果是否为"已打开" */
function l$e(e: any): boolean {
  return !!e && !e.is_error && typeof e.content === "string" && e.content.startsWith(a$e);
}

/** NN @190270 —— 从结果提取 artifact URL（唯一 http 链接） */
function NN(e: any): string | undefined {
  const t = e?.content;
  if (!e || e.is_error || typeof t !== "string") return;
  if (!Bqt.some((i) => t.startsWith(i))) return;
  const n = [...t.matchAll(/\bat (https?:\/\/\S+)/g)];
  if (n.length !== 1) return;
  return Nm(n[0]?.[1]);
}

/* ------------------------------------------------------------------ */
/* 拒绝原因提取（W5/jEe @267276-267281；常量 Kw/H5 @267260-267266）       */
/* ------------------------------------------------------------------ */

const Kw =
  "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed.";
const VEe = "User chose to stay in plan mode and continue planning"; // @267261
const H5 =
  "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). The user provided the following reason for the rejection: ";

function jEe(e: string): ReactNode {
  return (
    <>
      <b>Reason: </b> {e}
    </>
  );
}

/** W5 @267276 —— 从 is_error 结果提取用户拒绝原因 */
function W5(e: any): ReactNode | undefined {
  if (!e || !e.is_error || typeof e.content !== "string") return;
  const t = e.content;
  if (t.includes("<tool_use_error>") || t === Kw || !t.startsWith(H5)) return;
  return jEe(t.replace(H5, ""));
}

/* ------------------------------------------------------------------ */
/* 中断/无答案常量（@186303-186307、186353-186357、267297-267314）        */
/* ------------------------------------------------------------------ */

const e8 = "Tool permission request failed";
const E$t = "Tool permission stream closed before response received";
const I$t = "Stream closed";
const wWe = [`${e8}: AbortError: ${E$t}`, `${e8}: AbortError: ${I$t}`, e8];

const mN = "[Request interrupted by user for tool use]";
const gN =
  "[Tool call interrupted: the session ended before this call's result was recorded, so its outcome is unknown. Check whether it took effect before relying on it or running it again.]";
const O$ =
  "[Tool call result not in this copy: this session was copied from another session before that session recorded this call's result. The call may have finished there, may still be running there, or may never have run. Check whether it took effect before relying on it or running it again.]";

const BEt = "The user did not answer the questions.";
const KEe = ["Your questions have been answered: ", "The user answered: "];
const zEt = [
  ". You can now continue with these answers in mind.",
  ". Read the answers carefully — they may request clarification, changes, or that you not proceed — and follow what they actually say.",
];
const K7n = "The user responded: ";
const G7n = "(notes only)";
const Z7n = [" selected preview:", " notes: "];
const qEe = Q7n(Kw, H5);
const OEt = `To tell you how to proceed, the user said:
`;

/** Q7n @267369 —— 公共前缀 */
function Q7n(e: string, t: string): string {
  let n = 0;
  while (n < e.length && n < t.length && e[n] === t[n]) n++;
  return e.slice(0, n);
}

/** vse @267372 —— 结果文本（string 或首段 text） */
function vse(e: any): string | undefined {
  if (typeof e.content === "string") return Lt(e.content);
  if (Array.isArray(e.content)) {
    const t = e.content[0];
    return t?.type === "text" ? Lt(t.text) : undefined;
  }
  return;
}

/** HEt @267376 —— 结果 content 是否为单段 text */
function HEt(e: any): boolean {
  const t = e.content;
  return !(Array.isArray(t) && (t.length !== 1 || t[0]?.type !== "text"));
}

/** Y7n @267316 —— "To tell you how to proceed…" 拒绝说明 */
function Y7n(e: any): ReactNode | null {
  const t = e === undefined ? undefined : vse(e);
  if (t === undefined || !t.startsWith(qEe + OEt)) return null;
  const n = t.slice(qEe.length + OEt.length).trim();
  return n === "" ? null : jEe(n);
}

/** X7n @267342 —— 状态与结果是否矛盾 */
function X7n(e: string, t: any, n: ReactNode | null, i: unknown): boolean {
  if (!HEt(t)) return false;
  const o = vse(t);
  const r =
    i === "stream-closed" && t.is_error === true && o !== undefined && wWe.includes(o);
  const s = o === mN || o === gN;
  switch (e) {
    case "noAnswer":
      return o === BEt || s;
    case "sessionEnded":
      return o === Kw || s || r;
    case "declined":
      return o === Kw || n !== null;
    case "answered":
      return o === Kw || s || r;
  }
  // 原版无 default（调用方只传四种状态）；TS 控制流要求显式收尾
  return false;
}

/** V$ @188104 —— 权限请求失败判定（J7n 用） */
function V$(e: any): boolean {
  if (e.is_error !== true) return false;
  const t = e.content;
  if (typeof t === "string") return t.startsWith(e8);
  if (!Array.isArray(t)) return false;
  return t.some((n: any) => n.type === "text" && n.text.startsWith(e8));
}

type AskStatus = "pending" | "sessionEnded" | "noAnswer" | "other" | "declined" | "answered";

/** J7n @267388 —— 从结果推断提问状态 */
function J7n(e: any, t: boolean, n: unknown): AskStatus {
  if (!e) return "pending";
  if (t || n === "stream-closed") return "sessionEnded";
  if (V$(e)) return "noAnswer";
  const i = vse(e);
  if (i === undefined) return "other";
  if (e.is_error) {
    if (i.startsWith(gN)) return "sessionEnded";
    if (i.startsWith(mN) || i.startsWith(O$)) return "noAnswer";
    return i.startsWith(qEe) ? "declined" : "other";
  }
  if (i === BEt) return "noAnswer";
  if ([...KEe, K7n].some((o) => i.startsWith(o))) return "answered";
  return "other";
}

/** WEt @267430 —— 序列化 `"q"=answer` 对 */
function WEt(e: readonly string[], t: Map<string, string>): string {
  return e
    .filter((n) => t.has(n))
    .map((n) => `"${n}"="${t.get(n)}"`)
    .join(", ");
}

/** n9n @267412 —— 从 toolUseResult（answers+response）重构答案 */
function n9n(e: readonly string[], t: string, n: unknown): Map<string, string> | undefined {
  if (typeof n !== "object" || n === null) return;
  const { answers: i, response: o } = n as { answers?: unknown; response?: unknown };
  if (typeof i !== "object" || i === null) return;
  if (typeof o === "string" && o.trim() !== "") return;
  const r = new Map<string, string>();
  for (const [a, l] of Object.entries(i as Record<string, unknown>))
    if (typeof l === "string" && l !== "" && l !== G7n) r.set(a, l);
  if (r.size === 0) return;
  const s = WEt(e, r);
  return KEe.some((a) => zEt.some((l) => t === a + s + l)) ? r : undefined;
}

/** e9n @267417 —— 从结果文本反解 `"q"=answer` 列表 */
function e9n(e: readonly string[], t: string): Map<string, string> | undefined {
  const n = KEe.find((a) => t.startsWith(a));
  const i = zEt.find((a) => t.endsWith(a));
  if (n === undefined || i === undefined) return;
  const o = t.slice(n.length, t.length - i.length);
  const r = new Map<string, string>();
  let s = 0;
  for (let a = 0; a < e.length; a++) {
    const l = `"${e[a]}"=`;
    if (!o.startsWith(l, s)) continue;
    const c = s + l.length;
    let d = o.length;
    for (let p = a + 1; p < e.length; p++) {
      const f = o.indexOf(`, "${e[p]}"=`, c);
      if (f !== -1 && f < d) d = f;
    }
    const u = o.slice(c, d);
    if (!u.startsWith('"') || Z7n.some((p) => u.includes('"' + p))) return;
    const h = u.lastIndexOf('"');
    if (h > 1) r.set(e[a], u.slice(1, h));
    s = d + 2;
  }
  if (r.size === 0) return;
  return WEt(e, r) === o ? r : undefined;
}

/** t9n @267407 —— 组合重构答案（优先 toolUseResult，其次文本反解） */
function t9n(e: readonly string[], t: any, n: unknown, i = true): Map<string, string> | undefined {
  const o = HEt(t) ? vse(t) : undefined;
  if (o === undefined) return;
  return n9n(e, o, n) ?? (i ? e9n(e, o) : undefined);
}

/** o9n @267464 —— 从答案文本匹配下一个标签 */
function o9n(e: string, t: readonly string[]): { label: string; length: number } | undefined {
  let n: { label: string; length: number } | undefined;
  for (const i of t)
    if ((e === i || e.startsWith(i + ", ")) && (n === undefined || i.length > n.length))
      n = { label: i, length: i.length };
  return n;
}

/** i9n @267452 —— 答案 → picked/other（multiSelect 按逗号展开） */
function i9n(e: any, t: string): { question: unknown; picked: string[]; other: string | undefined } {
  const n = [
    ...(Array.isArray(e.options) ? e.options : [])
      .map((r: any) => r?.label)
      .filter((r: unknown) => typeof r === "string"),
    "Other",
  ] as string[];
  if (!e.multiSelect)
    return n.includes(t)
      ? { question: e, picked: [t], other: undefined }
      : { question: e, picked: [], other: t };
  const i: string[] = [];
  let o = t;
  for (;;) {
    const r = o9n(o, n);
    if (r === undefined) break;
    i.push(r.label);
    o = o.slice(r.length);
    if (o === "") return { question: e, picked: i, other: undefined };
    o = o.slice(2);
  }
  return { question: e, picked: i, other: o };
}

/** r9n @267474 —— 选项 selected/dimmed */
function r9n({ picked: e, other: t }: { picked: string[]; other: string | undefined }, n: string) {
  const i = e.includes(n);
  const o = e.length > 0 || t !== undefined;
  return { selected: i, dimmed: o && !i };
}

/** gse @267490 —— 选项预览文本 */
function gse(e: any): string | undefined {
  return typeof e?.preview === "string" && e.preview.trim() !== "" ? e.preview : undefined;
}

const s9n = 150; // @267495 预览悬停延时
const a9n = /^ {0,3}`{3,}[^`]*$/m; // @267496

/** l9n @267500 —— 预览文本包进围栏代码块 */
function l9n(e: string): string {
  const t = e.replace(/\n+$/, "");
  if (a9n.test(t)) return t;
  const n = Math.max(2, ...(t.match(/`+/g) ?? []).map((o) => o.length));
  const i = "`".repeat(n + 1);
  return `${i}text\n${t}\n${i}`;
}

/** FEt @267487 —— 过滤出 question 为字符串的提问 */
function FEt(e: any): any[] {
  return (Array.isArray(e?.questions) ? e.questions : []).filter(
    (t: any) => typeof t?.question === "string",
  );
}

/** Dpe @188222 —— 选项标签列表 */
function Dpe(e: any): string[] {
  return (Array.isArray(e.options) ? e.options : [])
    .map((t: any) => t?.label)
    .filter((t: unknown) => typeof t === "string");
}

/** HUe @188199 —— 所有 question/label 不含引号（`"q"=a` 格式安全） */
function HUe(e: any[]): boolean {
  return e.every(
    (t) => !t.question.includes('"') && Dpe(t).every((n) => !n.includes('"')),
  );
}

/** WUe @188216 —— multiSelect 标签不含 ", "（可安全反解） */
function WUe(e: any[]): boolean {
  return e.every(
    (t) => !t.multiSelect || Dpe(t).every((n) => !n.includes(", ")),
  );
}

/** q7n @267295 —— 状态标签 */
const q7n: Record<Exclude<AskStatus, "pending" | "other">, string> = {
  noAnswer: "No answer",
  declined: "Declined",
  sessionEnded: "Session ended before an answer",
  answered: "Answered",
};

/* ------------------------------------------------------------------ */
/* SendUserFile（pIe）辅助                                             */
/* ------------------------------------------------------------------ */

/** T9n @269277 —— files 归一为去空字符串数组 */
function T9n(e: unknown): string[] {
  return (Array.isArray(e) ? e : [e]).flatMap((n) =>
    typeof n === "string" && n.trim() !== "" ? [n.trim()] : [],
  );
}

/** R9n @269281 —— 未送达检测 */
const R9n = /\bNOT\b.*\bdelivered\b|reached only one of its viewers/;

/* ------------------------------------------------------------------ */
/* Ere @265397 —— WSL/UNC 网络路径判定（pIe header 用）                  */
/* ------------------------------------------------------------------ */

function T4n(e: string): boolean {
  if (/^[\\/]\?\?[\\/]/.test(e)) return true;
  if (!/^[\\/]/.test(e) || !e.includes("??")) return false;
  const t: string[] = [];
  for (const n of e.split(/[\\/]/)) {
    if (n === "" || n === ".") continue;
    if (n === "..") {
      t.pop();
      continue;
    }
    t.push(n);
  }
  return t[0] === "??";
}

function L4n(e: string): boolean {
  if (T4n(e)) return true;
  if (!/^[\\/]{2}/.test(e)) return false;
  const t = /^[\\/]{2}wsl(?:\$|\.localhost)[\\/]([^\\/]*)/i.exec(e);
  return t === null || /^\.{0,2}[. ]*$/.test(t[1] ?? "");
}

function R4n(e: string): boolean {
  let t = e.startsWith("/");
  const n: string[] = [];
  for (const i of e.split("/")) {
    if (i === "" || i === ".") continue;
    if (i === "..") {
      if (n.length > 0) n.pop();
      else t = true;
      continue;
    }
    n.push(i);
    if (
      t &&
      ((n.length === 2 && n[0].toLowerCase() === "net") ||
        (n.length === 3 && n[0].toLowerCase() === "network" && n[1].toLowerCase() === "servers"))
    )
      return true;
  }
  return false;
}

/** Ere @265397 —— 是否为不可打开的 UNC/WSL 路径（此时显示全文而非链接） */
function Ere(e: string): boolean {
  return L4n(e) || R4n(e);
}

/* ------------------------------------------------------------------ */
/* QEe（Claude in Chrome）辅助                                         */
/* ------------------------------------------------------------------ */

/** XEe @268434 —— chrome MCP 前缀；$Et @269668 = startsWith(XEe) */
const XEe = "mcp__claude-in-chrome__";
function $Et(e: string): boolean {
  return e.startsWith(XEe);
}

/** nW @268634 —— 截断加省略号 */
function nW(e: string, t: number): string {
  return e.length > t ? e.slice(0, t) + "…" : e;
}

/** g9n @268639 —— 提取 base64 截图 dataUrl */
function g9n(e: any): string | null {
  if (!e || !Array.isArray(e.content)) return null;
  for (const t of e.content)
    if (t.type === "image" && t.source?.type === "base64")
      return `data:${t.source.media_type};base64,${t.source.data}`;
  return null;
}

/** b9n @268652 —— MCP 名 → 展示名 */
function b9n(e: string): string {
  switch (e) {
    case "tabs_create_mcp":
      return "tabs_create";
    case "tabs_context_mcp":
      return "tabs_context";
    default:
      return e;
  }
}

/** v9n @268661 —— 剥离结果尾部的 "Tab Context:" 段 */
function v9n(e: any): any {
  if (!e) return;
  if (typeof e.content === "string") {
    const t = e.content.lastIndexOf("\nTab Context:\n");
    if (t !== -1) return { ...e, content: e.content.slice(0, t) };
    return e;
  }
  if (Array.isArray(e.content)) {
    const t = e.content.map((n: any) => {
      if (n.type === "text") {
        const i = n.text.lastIndexOf("\nTab Context:\n");
        if (i !== -1) return { ...n, text: n.text.slice(0, i) };
      }
      return n;
    });
    return { ...e, content: t };
  }
  return e;
}

/** m9n @268687 —— 按 chrome 工具与 input 生成摘要 */
function m9n(e: string, t: any): string | null {
  switch (e) {
    case "navigate":
      if (typeof t.url === "string")
        try {
          return new URL(t.url).hostname;
        } catch {
          return nW(t.url, 30);
        }
      return null;
    case "find":
      if (typeof t.query === "string") return `pattern: ${nW(t.query, 30)}`;
      return null;
    case "computer":
      if (typeof t.action === "string") {
        const n = t.action;
        if (
          n === "left_click" ||
          n === "right_click" ||
          n === "double_click" ||
          n === "middle_click"
        )
          if (typeof t.ref === "string") return `${n} on ${t.ref}`;
          else if (Array.isArray(t.coordinate)) return `${n} at (${t.coordinate.join(", ")})`;
          else return n;
        else if (n === "type" && typeof t.text === "string") return `type "${nW(t.text, 15)}"`;
        else if (n === "key" && typeof t.text === "string") return `key ${t.text}`;
        else if (n === "scroll" && typeof t.scroll_direction === "string")
          return `scroll ${t.scroll_direction}`;
        else if (n === "wait" && typeof t.duration === "number") return `wait ${t.duration}ms`;
        else if (n === "left_click_drag") return "drag";
        else if (n === "screenshot") return "screenshot";
        else return n;
      }
      return null;
    case "gif_creator":
      if (typeof t.action === "string") return t.action;
      return null;
    case "resize_window":
      if (typeof t.width === "number" && typeof t.height === "number") return `${t.width}x${t.height}`;
      return null;
    case "read_console_messages":
      if (typeof t.pattern === "string") return `pattern: ${nW(t.pattern, 20)}`;
      if (t.onlyErrors === true) return "errors only";
      return null;
    case "read_network_requests":
      if (typeof t.urlPattern === "string") return `pattern: ${nW(t.urlPattern, 20)}`;
      return null;
    case "javascript_tool":
      return "execute";
    default:
      return null;
  }
}

/** yse @268746 —— chrome 工具完成文案 */
function yse(e: string): string | null {
  switch (e) {
    case "navigate":
      return "Navigation completed";
    case "tabs_create_mcp":
    case "tabs_create":
      return "Tab created";
    case "tabs_context_mcp":
    case "tabs_context":
      return "Tabs read";
    case "form_input":
      return "Input completed";
    case "computer":
      return "Action completed";
    case "resize_window":
      return "Window resized";
    case "find":
      return "Search completed";
    case "gif_creator":
      return "GIF action completed";
    case "read_console_messages":
      return "Console messages retrieved";
    case "read_network_requests":
      return "Network requests retrieved";
    case "javascript_tool":
      return "Script executed";
    case "read_page":
      return "Page read";
    case "get_page_text":
      return "Text retrieved";
    case "upload_image":
      return "Image uploaded";
    case "update_plan":
      return "Plan updated";
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* cIe（MCP 工具）辅助                                                 */
/* ------------------------------------------------------------------ */

/** sW @269119 —— MCP 工具判定 */
function sW(e: string): boolean {
  return e.startsWith("mcp__");
}
/** sIe @269123 —— 服务器名 */
function sIe(e: string): string {
  return e.slice(5).split("__")[0] || "";
}
/** aIe @191127 —— 工具名（下划线分段重组） */
function aIe(e: string): string {
  return e.slice(5).split("__").slice(1).join("__") || "";
}
/** lIe @191131 —— 下划线名 → 空格分隔（k9n 特例映射） */
function lIe(e: string): string {
  return e
    .split("_")
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase())
    .map((t) => k9n[t] || t)
    .join(" ");
}
/** E9n @269136 —— `tool (Server)` 展示名 */
function E9n(e: string): string {
  const t = lIe(sIe(e));
  const n = aIe(e);
  return n ? `${n} (${t})` : t;
}
/** oA @269137 —— MCP 名 → 展示名 */
function oA(e: string): string {
  return sW(e) ? E9n(e) : e;
}

/** I9n @269138 —— header 摘要优先字段 */
const I9n = ["query", "message", "channel", "repo", "url", "path", "title", "search", "text"];

/** QEt @269155 —— 截断（同 nW） */
function QEt(e: string, t: number): string {
  return e.length > t ? e.slice(0, t) + "…" : e;
}

/** L9n @269140 —— MCP header 摘要 */
function L9n(e: any): string | null {
  for (const t of I9n) {
    const n = e[t];
    if (typeof n !== "string" || !n) continue;
    if (t === "channel") return `#${n}`;
    if (t === "url")
      try {
        return new URL(n).hostname;
      } catch {
        return QEt(n, 30);
      }
    return QEt(n, 40);
  }
  return null;
}

/** k9n @269537 —— 人性化特例 */
const k9n: Record<string, string> = { Github: "GitHub", Pubmed: "PubMed", Ai: "AI" };

/* ------------------------------------------------------------------ */
/* 工具名常量（@8909-8916）                                             */
/* ------------------------------------------------------------------ */

const Vk = "ExitPlanMode";
const sc = "AskUserQuestion";
const bN = "TodoWrite";
const $k = "Read";
const B$ = "SendUserFile";
const Uy = "ReadCoalesced";

/* ------------------------------------------------------------------ */
/* 图标（Heroicons 风格，Fe @270170 工厂产物）                          */
/* ------------------------------------------------------------------ */

interface IconProps {
  title?: string;
  titleId?: string;
  className?: string;
}

/** Tb @254772 —— ChevronDown */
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
      {title ? (
        <title id={titleId}>{title}</title>
      ) : null}
      <path
        fillRule="evenodd"
        d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
});

/** j1 @254824 —— ChevronUp（JSX 用大写别名 J1） */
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
      {title ? (
        <title id={titleId}>{title}</title>
      ) : null}
      <path
        fillRule="evenodd"
        d="M9.47 6.47a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 1 1-1.06 1.06L10 8.06l-3.72 3.72a.75.75 0 0 1-1.06-1.06l4.25-4.25Z"
        clipRule="evenodd"
      />
    </svg>
  );
});

const J1 = j1; // JSX 大写别名（小写符号在 JSX 中会被当作内建元素）

/** eu @254951 —— XMark（关闭） */
const eu = forwardRef<SVGSVGElement, IconProps>(function EuIcon(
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
      {title ? (
        <title id={titleId}>{title}</title>
      ) : null}
      <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
    </svg>
  );
});
const Eu = eu; // JSX 大写别名（小写符号在 JSX 中会被当作内建元素）

/* ------------------------------------------------------------------ */
/* 渲染基类 uo @266873                                                 */
/* ------------------------------------------------------------------ */

class uo {
  /** 基类未直接实例化；原版子类各自定义 name */
  name: string = "";
  /** @266874 隐藏标记（vIe 置 true，注册表命中后整卡不渲染） */
  hidden = false;

  header(_ctx: HostContext, _input: ToolInput): ReactNode {
    return (
      <>
        <span className={Ft.toolNameText}>{this.name}</span>
      </>
    );
  }

  body(
    ctx: HostContext,
    input: ToolInput,
    result: any,
    _progress: ToolProgress,
    extras: ToolExtras,
  ): ReactNode {
    const r = this.renderInput(ctx, input);
    const s = this.renderOutput(ctx, result, input);
    const a = this.toolDescription(input);
    return (
      <>
        {a && <Er>{a}</Er>}
        {(r || s) && (
          <div className={Ft.toolBody}>
            <div className={Ft.toolBodyGrid}>{[r, s]}</div>
          </div>
        )}
      </>
    );
  }

  permissionRequest(
    _ctx: HostContext,
    _input: ToolInput,
    _onInputChange?: unknown,
    _options?: unknown,
  ): ReactNode {
    return null;
  }

  renderInput(ctx: HostContext, input: ToolInput): ReactNode {
    if (input && Object.keys(input).length > 0) {
      const n = JSON.stringify(input, null, 2);
      const i = nA(n)
        ? () => {
            fileOpenerOf(ctx).openContent(n, `${this.name} tool input`, false);
          }
        : undefined;
      return (
        <div className={Ft.toolBodyRow}>
          <div className={Ft.toolBodyRowLabel}>IN</div>
          <div className={Ft.toolBodyRowContent} {...dy(i, cy)}>
            <pre>{n}</pre>
          </div>
        </div>
      );
    }
    return null;
  }

  renderOutput(ctx: HostContext, t: any, n?: ToolInput): ReactNode {
    if (t && Object.keys(t).length > 0) {
      const i = this.toOutputContent(t);
      const o =
        i && nA(i)
          ? () => {
              fileOpenerOf(ctx).openContent(i, `${this.name} tool output`, false);
            }
          : undefined;
      const r = new ca(t);
      return (
        <div className={Ft.toolBodyRow}>
          <div className={Ft.toolBodyRowLabel}>OUT</div>
          <div className={Ft.toolBodyRowContent} {...dy(o, cy)}>
            {hostRenderContent(ctx, r)}
          </div>
        </div>
      );
    }
    return null;
  }

  /** @266947 —— 结果 → 纯文本（text/tool_result 展开，其余类型返回空） */
  toOutputContent(e: any): string {
    switch (e.type) {
      case "text":
        return e.text;
      case "tool_result": {
        const t = e;
        if (typeof t.content === "string") return t.content;
        else if (Array.isArray(t.content))
          return t.content
            .map((n: any) => this.toOutputContent(n))
            .filter((n: string) => !!n)
            .join("\n");
        return "";
      }
      case "image":
      case "tool_use":
      case "server_tool_use":
      case "web_search_tool_result":
      case "web_fetch_tool_result":
      case "code_execution_tool_result":
      case "bash_code_execution_tool_result":
      case "text_editor_code_execution_tool_result":
      case "tool_search_tool_result":
      case "container_upload":
      case "tool_reference":
      case "document":
      case "thinking":
      case "redacted_thinking":
      case "search_result":
      default:
        return "";
    }
  }

  toolDescription(_input: ToolInput): string | undefined {
    return;
  }
}

/* ------------------------------------------------------------------ */
/* WEe @266991 —— AgentOutputTool                                       */
/* ------------------------------------------------------------------ */

export class WEe extends uo {
  name = "AgentOutputTool";
  body(): null {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* UEe @266997 —— Artifact                                              */
/* ------------------------------------------------------------------ */

export class UEe extends uo {
  name = Yk;
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <div>
        {[
          <span key="t" className={Ft.toolNameText}>
            Artifact
          </span>,
          <span key="s" className={Ft.toolNameTextSecondary}>
            {input.file_path}
          </span>,
        ]}
      </div>
    );
  }
  renderInput(): null {
    return null;
  }
  renderOutput(ctx: HostContext, t: any): ReactNode {
    const n = NN(t);
    if (!n) return super.renderOutput(ctx, t);
    const i = l$e(t)
      ? "Opened"
      : typeof t?.content === "string" && t.content.startsWith("Created ")
        ? "Created"
        : "Published";
    return (
      <div className={Ft.toolBodyPlainText}>
        {[i, " —", " ", <span key="a" className={Ft.toolNameTextSecondary}>
          <a href={n} target="_blank" rel="noopener noreferrer">
            Open artifact ↗
          </a>
        </span>]}
      </div>
    );
  }
}

/* ------------------------------------------------------------------ */
/* GEe @267514 —— AskUserQuestion                                       */
/* ------------------------------------------------------------------ */

/** c9n @267540 —— 状态行 + 可折叠内容 */
function c9n({
  status,
  questionCount,
  reason,
  children,
}: {
  status: string;
  questionCount: number;
  reason: ReactNode | null;
  children: ReactNode;
}): ReactNode {
  const [o, r] = useState(true);
  return (
    <>
      <Er
        onClick={() => r((s) => !s)}
        expanded={o}
      >
        <span className={Vo.statusLine}>
          {[
            status,
            questionCount > 0 && (
              <Fragment key="c">
                {" "}
                · {questionCount} {rc(questionCount, "question")}
              </Fragment>
            ),
            o ? <J1 key="u" /> : <Tb key="d" />,
          ]}
        </span>
      </Er>
      {reason && <Er>{reason}</Er>}
      {o && children !== null && <div className={Ft.toolBody}>{children}</div>}
    </>
  );
}
const C9n = c9n; // JSX 大写别名

/** UEt @267588 —— 问题标题 */
function UEt({ question }: { question: string }): ReactNode {
  return (
    <div className={Vo.questionHeader}>
      <span className={Vo.questionTextLarge}>{question}</span>
    </div>
  );
}

/** bse @267596 —— 选项行（radio/checkbox，只读态用于回答回顾） */
function bse({
  multiSelect: e,
  label: t,
  description: n,
  selected: i,
  dimmed: o = false,
  confirming: r = false,
  highlighted: s = false,
  describedBy: a,
  onSelect: l,
  onHighlight: c,
  onHover: d,
  onHoverEnd: u,
  children: h,
}: {
  multiSelect?: boolean;
  label: string;
  description?: ReactNode;
  selected?: boolean;
  dimmed?: boolean;
  confirming?: boolean;
  highlighted?: boolean;
  describedBy?: string;
  onSelect?: () => void;
  onHighlight?: () => void;
  onHover?: () => void;
  onHoverEnd?: () => void;
  children?: ReactNode;
}): ReactNode {
  const p = l === undefined;
  return (
    <div
      className={`${Vo.option} ${r ? Vo.optionConfirming : ""} ${p ? Vo.optionReadOnly : ""} ${o ? Vo.optionDimmed : ""} ${s ? Vo.optionHighlighted : ""}`}
      tabIndex={p ? undefined : 0}
      role={e ? "checkbox" : "radio"}
      aria-checked={i}
      aria-disabled={p ? true : undefined}
      aria-describedby={a}
      onClick={l}
      onMouseEnter={d}
      onMouseLeave={u}
      onFocus={c}
      onKeyDown={
        l &&
        ((f) => {
          if (f.key === "Enter" || f.key === " ") {
            f.preventDefault();
            if (f.repeat) return;
            l();
          }
        })
      }
    >
      {[
        <div key="cb" className={Vo.optionCheckbox}>
          {e ? (
            <div className={`${Vo.checkbox} ${i ? Vo.checkboxChecked : ""}`}>
              {i && (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M2 6L5 9L10 3"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </div>
          ) : (
            <div className={`${Vo.radio} ${i ? Vo.radioChecked : ""}`}>
              {i && <div className={Vo.radioDot} />}
            </div>
          )}
        </div>,
        <div key="ct" className={Vo.optionContent}>
          {[
            <div key="l" className={Vo.optionLabel}>
              {t}
            </div>,
            n && (
              <div key="d" className={Vo.optionDescription}>
                {n}
              </div>
            ),
            h,
          ]}
        </div>,
      ]}
    </div>
  );
}
const Bse = bse; // JSX 大写别名

/** d9n @267559 —— 已回答问题的只读回顾 */
function d9n({ answered: e }: { answered: Array<{ question: any; picked: string[]; other: string | undefined }> }): ReactNode {
  return (
    <div className={Vo.reviewBody}>
      {e.map((t, n) => {
        const { question: i, picked: o, other: r } = t;
        const s = (Array.isArray(i.options) ? i.options : []).filter(
          (a: any) => typeof a?.label === "string",
        );
        return (
          <div key={n} className={Vo.questionBlock}>
            {[
              <UEt key="h" question={i.question} />,
              <div key="o" className={Vo.optionsContainer}>
                {[
                  s.map((a: any, l: number) => (
                    <Bse
                      key={l}
                      multiSelect={i.multiSelect}
                      label={a.label}
                      description={a.description}
                      {...r9n(t, a.label)}
                    />
                  )),
                  (r !== undefined || o.includes("Other")) && (
                    <Bse
                      key="other"
                      multiSelect={i.multiSelect}
                      label="Other"
                      selected={true}
                      dimmed={false}
                    >
                      {r !== undefined && (
                        <div className={`${Vo.optionDescription} ${Vo.typedAnswer}`}>{r}</div>
                      )}
                    </Bse>
                  ),
                ]}
              </div>,
            ]}
          </div>
        );
      })}
    </div>
  );
}
const D9n = d9n; // JSX 大写别名

export class GEe extends uo {
  name = sc;
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    const n = FEt(input).length;
    return (
      <span className={Ft.toolNameText}>{n === 1 ? "Question" : "Questions"}</span>
    );
  }
  body(
    ctx: HostContext,
    input: ToolInput,
    result: any,
    progress: ToolProgress,
    extras: ToolExtras,
  ): ReactNode {
    const r = extras?.questionReplay;
    if (r?.status === "showing") return null;
    const s = FEt(input);
    const a = HUe(s);
    const l =
      r?.status === "answered"
        ? "answered"
        : J7n(result, extras?.interruptedByShutdown ?? false, extras?.toolDenialUnanswered);
    if (l === "pending" || l === "other") return super.body(ctx, input, result, progress, extras);
    const c =
      r?.status === "answered"
        ? new Map(Object.entries(r.answers) as Array<[string, string]>)
        : l === "answered" && result !== undefined
          ? t9n(
              s.map((g: any) => g.question) as string[],
              result,
              extras?.toolUseResult,
              a,
            )
          : undefined;
    const d = l === "declined" ? (W5(result) ?? Y7n(result)) : null;
    const u =
      s.length === 0
        ? null
        : (
            <D9n
              answered={s.map((g: any) => {
                const y = c?.get(g.question);
                return y === undefined
                  ? { question: g, picked: [], other: undefined }
                  : WUe([g])
                    ? i9n(g, y)
                    : { question: g, picked: [], other: y };
              })}
            />
          );
    const h =
      result === undefined ? null : (
        <div className={Ft.toolBodyGrid}>{this.renderOutput(ctx, result, input)}</div>
      );
    const p =
      result !== undefined &&
      (l !== "answered" || r?.status === "answered") &&
      !X7n(l, result, d, extras?.toolDenialUnanswered)
        ? h
        : null;
    const f =
      l === "answered" && c === undefined
        ? h
        : u === null && p === null
          ? null
          : (
              <>
                {u}
                {p}
              </>
            );
    return (
      <C9n status={q7n[l]} questionCount={s.length} reason={d}>
        {f}
      </C9n>
    );
  }
  renderInput(): null {
    return null;
  }
  permissionRequest(
    ctx: HostContext,
    input: ToolInput,
    onInputChange: unknown,
    options: unknown,
  ): ReactNode {
    // 调用方以 unknown 传入（O9n @269697 组装的 fold/onClose/logEvent 形状）
    return (
      <U9n
        context={ctx}
        input={input}
        onInputChange={onInputChange as (value: unknown) => void}
        options={options as Parameters<typeof u9n>[0]["options"]}
      />
    );
  }
}

/* ------------------------------------------------------------------ */
/* ZEe @268044 —— TaskOutput                                            */
/* ------------------------------------------------------------------ */

export class ZEe extends uo {
  name = "TaskOutput";
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <div>
        {[
          <span key="t" className={Ft.toolNameText}>
            {this.name}
          </span>,
          " ",
          input.task_id && (
            <span key="s" className={Ft.toolNameTextSecondary}>
              {['task: "', input.task_id, '"']}
            </span>
          ),
        ]}
      </div>
    );
  }
  renderInput(): null {
    return null;
  }
  renderOutput(ctx: HostContext, t: any, n?: ToolInput): ReactNode {
    return super.renderOutput(ctx, t && wj(t), n);
  }
}

/* ------------------------------------------------------------------ */
/* QEe @268255 —— fallback①：Claude in Chrome MCP 工具                   */
/* ------------------------------------------------------------------ */

export class QEe extends uo {
  name: string;
  toolName: string;
  displayName: string;
  constructor(e: string) {
    super();
    this.name = e;
    this.toolName = e.startsWith(XEe) ? e.slice(XEe.length) : e;
    this.displayName = b9n(this.toolName);
  }
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    const n = m9n(this.toolName, input);
    const i = input.tabId;
    const o = i !== undefined ? `https://clau.de/chrome/tab/${i}` : null;
    return (
      <>
        {[
          <span key="t" className={Ft.toolNameText}>
            {["Claude in Chrome [", this.displayName, "]"]}
          </span>,
          o && (
            <a key="l" href={o} target="_blank" rel="noopener noreferrer" className={YEe.tabLink}>
              [Show Tab]
            </a>
          ),
          n && (
            <span key="s" className={Ft.toolNameTextSecondary}>
              {n}
            </span>
          ),
        ]}
      </>
    );
  }
  body(
    ctx: HostContext,
    input: ToolInput,
    result: any,
    progress: ToolProgress,
    extras: ToolExtras,
  ): ReactNode {
    if (result?.is_error) return super.body(ctx, input, result, progress, extras);
    if (this.toolName === "javascript_tool")
      return super.body(ctx, input, result, progress, extras);
    if (!result) return null;
    if (this.toolName === "computer") return this.renderComputerTool(input, result);
    if (
      [
        "find",
        "gif_creator",
        "read_console_messages",
        "read_network_requests",
        "read_page",
        "get_page_text",
        "update_plan",
      ].includes(this.toolName)
    )
      return this.renderOutputBox(ctx, result);
    const o = yse(this.toolName);
    if (!o) return null;
    return <Er>{o}</Er>;
  }
  /** @268302 —— computer 工具：截图 + 完成文案 */
  renderComputerTool(_input: ToolInput, t: any): ReactNode {
    const n = g9n(t);
    if (n) {
      const o = yse(this.toolName) || "Action completed";
      return (
        <>
          {[
            <Er key="m">{o}</Er>,
            <div key="c" className={YEe.screenshotContainer}>
              {/* VEt @268458 占位：缩略图 + 放大预览 */}
              <VEt label="Screenshot" dataUrl={n} />
            </div>,
          ]}
        </>
      );
    }
    const i = yse(this.toolName);
    if (!i) return null;
    return <Er>{i}</Er>;
  }
  /** @268320 —— 输出盒（无输出时退回完成文案） */
  renderOutputBox(ctx: HostContext, t: any): ReactNode {
    const n = this.renderOutput(ctx, t);
    if (!n) {
      const i = yse(this.toolName);
      if (i) return <Er>{i}</Er>;
      return null;
    }
    return (
      <div className={Ft.toolBody}>
        <div className={Ft.toolBodyGrid}>{n}</div>
      </div>
    );
  }
  renderOutput(ctx: HostContext, t: any, n?: ToolInput): ReactNode {
    return super.renderOutput(ctx, v9n(t), n);
  }
}

/* ------------------------------------------------------------------ */
/* iW @268538 —— ExitPlanMode                                           */
/* ------------------------------------------------------------------ */

/** 计划评论上下文（host 侧方法，HostContext 未声明） */
function planHost(ctx: HostContext) {
  return ctx as HostContext & {
    getPlanComments: (channelId: string) => Array<{ id: string; selectedText: string; comment: string }>;
    removePlanComment: (channelId: string, id: string) => void;
  };
}

export class iW extends uo {
  opener: FileOpener;
  static toolName = Vk;
  name = Vk;
  constructor(e: FileOpener) {
    super();
    this.opener = e;
  }
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    if (input?.planFilePath) {
      const i = input.planFilePath.split("/").pop();
      return (
        <>
          {[
            <span key="t" className={Ft.toolNameText}>
              {"Claude’s Plan "}
            </span>,
            <span key="s" className={Ft.toolNameTextSecondary}>
              <Aa onAction={() => this.opener.open(input.planFilePath)}>{i}</Aa>
            </span>,
          ]}
        </>
      );
    }
    const n = input?.plan ? "Claude’s Plan" : "Plan Mode";
    return <span className={Ft.toolNameText}>{n}</span>;
  }
  body(_ctx: HostContext, _input: ToolInput, n: any): ReactNode {
    const i = n && !n.is_error;
    const o = n ? (i ? "User approved the plan" : "Stayed in plan mode") : undefined;
    return o ? <Er>{o}</Er> : null;
  }
  /** @268563 —— 计划评论列表（U5 样式） */
  permissionRequest(ctx: HostContext, _input: ToolInput, _onInputChange?: unknown, options?: unknown): ReactNode {
    const o = (options as { channelId?: string } | undefined)?.channelId ?? "";
    const r = planHost(ctx).getPlanComments(o);
    return (
      <>
        {r.length > 0 && (
          <div className={U5.comments}>
            {[
              <div key="t" className={U5.commentsTitle}>
                {["Comments (", r.length, ")"]}
              </div>,
              <div key="l" className={U5.commentList}>
                {r.map((s) => (
                  <div key={s.id} className={U5.comment}>
                    {[
                      <div key="b" className={U5.commentBody}>
                        {[
                          <div key="q" className={U5.commentQuote}>
                            {`"${s.selectedText.length > 80 ? s.selectedText.slice(0, 80) + "…" : s.selectedText}"`}
                          </div>,
                          <div key="c">{s.comment}</div>,
                        ]}
                      </div>,
                      <button
                        key="r"
                        className={U5.removeComment}
                        onClick={() => planHost(ctx).removePlanComment(o, s.id)}
                        title="Remove comment"
                      >
                        ×
                      </button>,
                    ]}
                  </div>
                ))}
              </div>,
            ]}
          </div>
        )}
        <div className={ui.permissionRequestHeader}>
          {r.length > 0 ? "Continue planning" : "Accept this plan?"}
        </div>
        <div className={ui.permissionRequestDescription}>
          {r.length > 0
            ? `${r.length} comment${r.length === 1 ? "" : "s"} will be included as feedback`
            : "Select text in the preview to add comments"}
        </div>
      </>
    );
  }
}

/* ------------------------------------------------------------------ */
/* cIe @269172 —— fallback②：MCP 工具                                    */
/* ------------------------------------------------------------------ */

export class cIe extends uo {
  name: string;
  serverName: string;
  toolName: string;
  humanizedServerName: string;
  constructor(e: string) {
    super();
    this.name = e;
    this.serverName = sIe(e);
    this.toolName = aIe(e);
    this.humanizedServerName = lIe(this.serverName);
  }
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    const n = L9n(input);
    return (
      <>
        {[
          <span key="t" className={Ft.toolNameText}>
            {[this.humanizedServerName, " [", this.toolName, "]"]}
          </span>,
          n && (
            <span key="s" className={Ft.toolNameTextSecondary}>
              {n}
            </span>
          ),
        ]}
      </>
    );
  }
  renderInput(): null {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* uIe @269257 —— SandboxNetworkAccess                                   */
/* ------------------------------------------------------------------ */

export class uIe extends uo {
  name = "SandboxNetworkAccess";
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <div>
        {[
          <span key="t" className={Ft.toolNameText}>
            Network Access
          </span>,
          input.host && (
            <span key="s" className={Ft.toolNameTextSecondary}>
              {input.host}
            </span>
          ),
        ]}
      </div>
    );
  }
  renderInput(): null {
    return null;
  }
  permissionRequest(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <>
        <div className={ui.permissionRequestHeader}>
          Allow network connection to this host?
        </div>
        <div className={ui.permissionRequestInput}>{input.host}</div>
      </>
    );
  }
}

/* ------------------------------------------------------------------ */
/* hIe @269283 —— Search                                                */
/* ------------------------------------------------------------------ */

export class hIe extends uo {
  name = "Search";
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <div>
        {[
          <span key="t" className={Ft.toolNameText}>
            Search
          </span>,
          " ",
          <span key="s" className={Ft.toolNameTextSecondary}>
            {['pattern: "', input.pattern, '"']}
          </span>,
        ]}
      </div>
    );
  }
  permissionRequest(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <>
        <div className={ui.permissionRequestHeader}>
          {input.path ? (
            <>
              {[
                "Allow searching in",
                " ",
                <span key="p" className={ui.permissionPath}>
                  {input.path}
                </span>,
                "?",
              ]}
            </>
          ) : (
            "Allow this search"
          )}
        </div>
      </>
    );
  }
}

/* ------------------------------------------------------------------ */
/* pIe @269322 —— SendUserFile                                          */
/* ------------------------------------------------------------------ */

export class pIe extends uo {
  opener: FileOpener;
  name = B$;
  constructor(e: FileOpener) {
    super();
    this.opener = e;
  }
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    const n = T9n(input?.files);
    if (n.length === 0)
      return <span className={Ft.toolNameText}>{this.name}</span>;
    return (
      <>
        {[
          <span key="t" className={Ft.toolNameText}>
            Sent{" "}
          </span>,
          n.map((i, o) => (
            <Fragment key={o}>
              {o > 0 && <span>{", "}</span>}
              <span className={Ft.toolNameTextSecondary}>
                {Ere(i) ? i : <Aa onAction={() => this.opener.open(i)}>{i.split(/[\\/]/).pop() || i}</Aa>}
              </span>
            </Fragment>
          )),
        ]}
      </>
    );
  }
  renderInput(): null {
    return null;
  }
  renderOutput(ctx: HostContext, t: any, n?: ToolInput): ReactNode {
    if (t === undefined || (!t.is_error && !R9n.test(this.toOutputContent(t)))) return null;
    return super.renderOutput(ctx, t, n);
  }
  toolDescription(input: ToolInput): string | undefined {
    const t = input?.caption;
    return typeof t === "string" && t !== "" ? t : undefined;
  }
}

/* ------------------------------------------------------------------ */
/* fIe @269373 —— Skill                                                 */
/* ------------------------------------------------------------------ */

/** slashCommands 上下文（host 侧，HostContext 未声明） */
function slashHost(ctx: HostContext) {
  return ctx as HostContext & {
    slashCommands?: { value?: Array<{ name: string; description?: string }> | null };
  };
}

export class fIe extends uo {
  name = "Skill";
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    const n = input.skill?.replace(/^\//, "") || "";
    return (
      <>
        {[
          <span key="t" className={Ft.toolNameText}>
            {n}
          </span>,
          <span key="s" className={Ft.toolNameTextSecondary}>
            skill
          </span>,
        ]}
      </>
    );
  }
  body(): null {
    return null;
  }
  permissionRequest(ctx: HostContext, input: ToolInput): ReactNode {
    const i = input.skill?.replace(/^\//, "") || "";
    const o = slashHost(ctx).slashCommands?.value?.find((s) => s.name === i);
    const r = Lt(o?.description ?? "");
    return (
      <>
        {[
          <div key="h" className={ui.permissionRequestHeader}>
            {[
              "Use skill",
              " ",
              <span key="p" className={ui.permissionPath}>
                {["/", i]}
              </span>,
              "?",
            ]}
          </div>,
          <div key="n" className={ui.skillNote}>
            Claude may use instructions, code, or files from this skill.
          </div>,
          r && (
            <div key="d" className={ui.permissionRequestDescription}>
              {r}
            </div>
          ),
          input.args && (
            <div key="a" className={ui.permissionRequestDescription}>
              {["Arguments: ", input.args]}
            </div>
          ),
        ]}
      </>
    );
  }
}

/* ------------------------------------------------------------------ */
/* mIe @269418 —— Agent                                                 */
/* ------------------------------------------------------------------ */

export class mIe extends uo {
  name = "Agent";
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <div>
        {[
          <span key="t" className={Ft.toolNameText}>
            Agent:
          </span>,
          <span key="s" className={Ft.toolNameTextSecondary}>
            {input.description}
          </span>,
        ]}
      </div>
    );
  }
  renderInput(ctx: HostContext, input: ToolInput): ReactNode {
    if (!input.prompt) return null;
    const n = () => {
      fileOpenerOf(ctx).openContent(input.prompt, `${this.name} tool input`, false);
    };
    return (
      <div className={Ft.toolBodyRow}>
        {[
          <div key="l" className={Ft.toolBodyRowLabel}>
            IN
          </div>,
          <div key="c" className={Ft.toolBodyRowContent} {...dy(n, cy)}>
            <pre>{input.prompt}</pre>
          </div>,
        ]}
      </div>
    );
  }
  renderOutput(): null {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* bIe @269506 —— TodoWrite                                             */
/* ------------------------------------------------------------------ */

interface TodoItem {
  content: string;
  status: string; // TODO: "pending" | "in_progress" | "completed" 精确化
}

/** B7 @269462 —— 复选框（FvGYOg） */
const B7 = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { className?: string }>(
  function B7Checkbox({ className: t, ...n }, i) {
    return <input ref={i} type="checkbox" className={t ? `${gIe.checkbox} ${t}` : gIe.checkbox} {...n} />;
  },
);

/** N9n @269465 —— 状态复选框（completed 勾选 / in_progress 半选） */
function N9n({ status: e }: { status: string }): ReactNode {
  const t = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (t.current) {
      if (e === "completed") {
        t.current.checked = true;
        t.current.indeterminate = false;
      } else if (e === "in_progress") {
        t.current.checked = false;
        t.current.indeterminate = true;
      } else {
        t.current.checked = false;
        t.current.indeterminate = false;
      }
    }
  }, [e]);
  return <B7 ref={t} disabled={true} />;
}

/** JEt @269477 —— 待办列表 */
function JEt({ todos: e }: { todos: TodoItem[] }): ReactNode {
  useSignals(); // 原 Dt()
  if (!e || e.length === 0) return null;
  return (
    <div className={rA.todoListContainer}>
      <ul className={rA.todoList}>
        {e.map((t, n) => (
          <li key={n} className={`${rA.todoItem} ${t.status === "completed" ? rA.completed : ""}`}>
            {[
              <N9n key="c" status={t.status} />,
              <div key="ct" className={rA.content}>
                {t.content}
              </div>,
            ]}
          </li>
        ))}
      </ul>
    </div>
  );
}

export class bIe extends uo {
  name = bN;
  header(_ctx: HostContext): ReactNode {
    return (
      <div>
        <span className={Ft.toolNameText}>Update Todos</span>
      </div>
    );
  }
  body(ctx: HostContext, input: ToolInput, result: any, progress: ToolProgress, extras: ToolExtras): ReactNode {
    if (input && input.todos && Array.isArray(input.todos)) return <JEt todos={input.todos} />;
    return super.body(ctx, input, result, progress, extras);
  }
}

/* ------------------------------------------------------------------ */
/* vIe @269522 —— ToolSearch（hidden：整卡隐藏）                         */
/* ------------------------------------------------------------------ */

export class vIe extends uo {
  name = "ToolSearch";
  hidden = true;
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <div>
        {[
          <span key="t" className={Ft.toolNameText}>
            Search tools
          </span>,
          <span key="s" className={Ft.toolNameTextSecondary}>
            {['"', input.query ?? "…", '"']}
          </span>,
        ]}
      </div>
    );
  }
  body(_ctx: HostContext, _input: ToolInput, n: any): ReactNode {
    if (!n) return null;
    const i = n.content;
    let o = 0;
    if (typeof i === "string") {
      if (i.includes("No matching")) return <Er>No tools found</Er>;
    } else if (Array.isArray(i)) o = i.filter(yoe).length;
    if (o === 0) return <Er>No tools found</Er>;
    return <Er>{o === 1 ? "Found 1 tool" : `Found ${o} tools`}</Er>;
  }
}

/* ------------------------------------------------------------------ */
/* Sse @269548 —— fallback③：通用                                       */
/* ------------------------------------------------------------------ */

export class Sse extends uo {
  name: string;
  constructor(e: string) {
    super();
    this.name = e;
  }
}

/* ------------------------------------------------------------------ */
/* _Ie @269555 —— WebFetch                                              */
/* ------------------------------------------------------------------ */

export class _Ie extends uo {
  name = "WebFetch";
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    const n = Nm(input.url);
    return (
      <div>
        {[
          <span key="t" className={Ft.toolNameText}>
            Web Fetch
          </span>,
          <span key="s" className={Ft.toolNameTextSecondary}>
            {n ? (
              <a href={n} target="_blank" rel="noopener noreferrer">
                {input.url}
              </a>
            ) : (
              input.url
            )}
          </span>,
        ]}
      </div>
    );
  }
  renderInput(): null {
    return null;
  }
  renderOutput(ctx: HostContext, t: any, n?: ToolInput): ReactNode {
    if (!t || t.is_error || !n?.url) return super.renderOutput(ctx, t);
    return (
      <div className={Ft.toolBodyPlainText}>{["Fetched from ", n.url]}</div>
    );
  }
  permissionRequest(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <>
        {[
          <div key="h" className={ui.permissionRequestHeader}>
            Allow fetching this url?
          </div>,
          <div key="i" className={ui.permissionRequestInput}>
            {input.url}
          </div>,
        ]}
      </>
    );
  }
}

/* ------------------------------------------------------------------ */
/* yIe @269598 —— WebSearch                                             */
/* ------------------------------------------------------------------ */

export class yIe extends uo {
  name = "WebSearch";
  header(_ctx: HostContext, input: ToolInput): ReactNode {
    return (
      <div>
        {[
          <span key="t" className={Ft.toolNameText}>
            Web Search
          </span>,
          <span key="s" className={Ft.toolNameTextSecondary}>
            {input.query}
          </span>,
        ]}
      </div>
    );
  }
  renderInput(): null {
    return null;
  }
  toolDescription(input: ToolInput): string | undefined {
    const t: string[] = [];
    if (input.allowed_domains?.length) t.push(`Allowed: ${input.allowed_domains.join(", ")}`);
    if (input.blocked_domains?.length) t.push(`Blocked: ${input.blocked_domains.join(", ")}`);
    return t.length > 0 ? t.join(" · ") : undefined;
  }
  permissionRequest(_ctx: HostContext, input: ToolInput): ReactNode {
    const n = this.toolDescription(input);
    return (
      <>
        {[
          <div key="h" className={ui.permissionRequestHeader}>
            Allow searching for this query?
          </div>,
          <div key="i" className={ui.permissionRequestInput}>
            {input.query}
          </div>,
          n && (
            <div key="d" className={ui.permissionRequestInput}>
              {n}
            </div>
          ),
        ]}
      </>
    );
  }
}

/* ------------------------------------------------------------------ */
/* webToolRenderers —— 与 Eg @269634 同序的静态子集                      */
/* ------------------------------------------------------------------ */

/** 静态注册表用 opener 占位：原版 Eg 每次调用以 context.fileOpener 新建实例
 *  （TODO: 整合时改用 createWebToolRenderers(context.fileOpener) 重建数组） */
const staticOpener: FileOpener = {
  open: () => {},
  openContent: () => {},
};

export const webToolRenderers: ToolRenderer[] = [
  new WEe(),
  new UEe(),
  new ZEe(),
  new mIe(),
  new bIe(),
  new hIe(),
  new _Ie(),
  new iW(staticOpener),
  new pIe(staticOpener),
  new fIe(),
  new GEe(),
  new yIe(),
  new vIe(),
  new uIe(),
];

/** Eg @269634 同构工厂：按传入 opener 构建本组渲染器（文件系/Glob/Grep 等由任务B提供） */
export function createWebToolRenderers(opener: FileOpener): ToolRenderer[] {
  return [
    new WEe(),
    new UEe(),
    new ZEe(),
    new mIe(),
    new bIe(),
    new hIe(),
    new _Ie(),
    new iW(opener),
    new pIe(opener),
    new fIe(),
    new GEe(),
    new yIe(),
    new vIe(),
    new uIe(),
  ];
}

/** 供整合方使用：ToolUseContent 从 ToolCard 原样转出 */
export type { ToolUseContent };
