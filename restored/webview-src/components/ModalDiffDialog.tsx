/**
 * components/ModalDiffDialog.tsx —— 还原自 minified bundle 的 Modal Diff 模块。
 *
 * 还原范围（webview/index.pretty.js）：
 *   - jEt 上下文 / ModalDiffProvider qEt / useModalDiff xse：行 268632-268650
 *   - DiffEditorInline ZEt（Monaco diff 编辑器包装，props original/modified/
 *     language/filePath，点击展开为模态）：行 268676-268806
 *   - ModalDiffDialog PIt（全屏 diff 弹窗，createPortal 到 document.body）：行 271665-271778
 *   - IconButton PEt：行 267196-267213（fse/YKLzCw，styles.ts 已有 stylesYKLzCw）
 *   - CloseIcon eu = Vt(Kxn)：行 254930-254951
 *   - CloseButton Lc：行 267214-267222
 *   - 辅助函数：TEe 265693-265698；eA 265704-265715；YD 178858-178862；
 *     $V 178865-178867（WPe = y0() 行 178837，y0 信号实现 177348-177380）；
 *     Y1 265103；xg 265104-265106；Cre/D7 265153-265158（写方 A7t 行 265192）；
 *     NEt 266832-266849；tA 266851-266857；CR 265588-265601（dH = y0() 行 265585、
 *     Ioe 注册表 265586）；eIe 268655；tIe 268659；KEt 268661；GEt 268663-268664
 *
 * 样式模块：
 *   - iA（diffEditorWrapper_s6OFow 等 8 类，行 268665-268674）：styles.ts 中无
 *     s6OFow，按规则在本文件内联为 stylesS6OFow（含原符号与行号）。
 *   - pA（modalBackdrop_oXZawA 等 5 类，行 271656-271662）：styles.ts 已导出
 *     stylesoXZawA，直接 import。
 *   - fse（iconButton_YKLzCw 等 3 类，行 267183-267187）：styles.ts 已导出
 *     stylesYKLzCw，直接 import。
 *
 * 标识符映射（压缩名 → 语义名）：
 *   G→useRef  B→useState  Z→useEffect  ut→useCallback（行为证据：全部按回调使用）
 *   nc→useId  ni→useLayoutEffect  ak→useContext  sk→createContext  Vt→forwardRef
 *   Jb→createPortal（行 7511，挂 document.body）  m/k→createElement  me→Fragment
 *   gh→monaco 命名空间（Zc = gh.editor 行 127120，lB = gh.Uri 行 127118）
 *
 * 注意：AppShell.tsx（已完成、规则禁改）在行 120-158 内联了一份 ModalDiffProvider
 *   （同原符号 qEt）。本文件按原模块结构同时导出 Provider / 上下文 / hook；
 *   最终集成时 AppShell 应改为从本文件导入 ModalDiffProvider / useModalDiff，
 *   placeholders.ts 的 ModalDiffDialog 占位改为 re-export 本文件导出。
 *   （原 bundle 中 qEt/xse/PIt 共享同一模块级 jEt。）
 */

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useOverlayRegistration } from "../overlay";
import { fontSizeRecalcEvents } from "../connection";
import { stylesoXZawA as pA, stylesYKLzCw as fse } from "../styles";

// ════════════════════════════════════════════════════════════════════
// Monaco 命名空间（原 gh；Zc = gh.editor 行 127120，lB = gh.Uri 行 127118）。
// TODO: 还原工程未安装 monaco-editor 包，这里用宽松接口按实际调用点声明字段，
//       并以全局 gh 取值；真实构建时替换为 `import * as gh from "monaco-editor"`。
// ════════════════════════════════════════════════════════════════════

interface MonacoIDisposable {
  dispose(): void;
}

interface MonacoITextModel {
  setValue(value: string): void;
  getLanguageId(): string;
  dispose(): void;
}

interface MonacoStandaloneCodeEditor {
  getContentHeight(): number;
  onDidContentSizeChange(
    listener: (event: { contentHeightChanged: boolean }) => void,
  ): MonacoIDisposable;
  setValue(value: string): void;
  dispose(): void;
}

interface MonacoDiffEditor {
  getOriginalEditor(): MonacoStandaloneCodeEditor;
  getModifiedEditor(): MonacoStandaloneCodeEditor;
  setModel(model: {
    original: MonacoITextModel | null;
    modified: MonacoITextModel | null;
  }): void;
  updateOptions(options: Record<string, unknown>): void;
  onDidChangeModel(listener: () => void): MonacoIDisposable;
  onDidUpdateDiff(listener: () => void): MonacoIDisposable;
  layout(dimension?: unknown): void;
  dispose(): void;
}

interface MonacoEditorNamespace {
  createDiffEditor(
    container: HTMLElement,
    options: Record<string, unknown>,
  ): MonacoDiffEditor;
  createModel(text: string, language?: string, uri?: unknown): MonacoITextModel;
  setModelLanguage(model: MonacoITextModel, language: string): void;
  setTheme(theme: string): void;
  ShowLightbulbIconMode: { Off: string };
}

interface MonacoUriNamespace {
  file(path: string): unknown;
}

// 原 bundle：monaco 通过内部加载器取到 gh 命名空间（行 127110-127127 附近）。
declare const gh: {
  editor: MonacoEditorNamespace;
  Uri: MonacoUriNamespace;
};
const Zc = gh.editor;
const lB = gh.Uri;

// ════════════════════════════════════════════════════════════════════
// 通用信号发射器（原 y0，行 177348-177380）：subscribe 返回退订函数，
// emit 依次调用监听器并聚合异常为 AggregateError。
// ════════════════════════════════════════════════════════════════════

function createSignal<Args extends unknown[]>() {
  const listeners = new Set<(...args: Args) => void>();
  return {
    subscribe(listener: (...args: Args) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(...args: Args): void {
      let errors: unknown[] | undefined;
      for (const listener of listeners) {
        try {
          listener(...args);
        } catch (error) {
          errors ??= [];
          errors.push(error);
        }
      }
      if (errors) {
        throw errors.length === 1
          ? errors[0]
          : new AggregateError(errors, "Signal listener(s) threw");
      }
    },
    clear(): void {
      listeners.clear();
    },
  };
}

// ── 编辑器字号（原 YD 行 178858 / $V 行 178865 / WPe 行 178837）──

/** 从 CSS 变量读取等宽字号（原 YWt 178854 + YD 178858；connection.readEditorFontSize 同逻辑,
 *  此处保留本地版供编辑器**初始**字号用,变更广播走 connection 的 fontSizeRecalcEvents） */
function editorFontSize(): number {
  const raw = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue("--app-monospace-font-size");
  const parsed = /^(\d+(?:\.\d+)?)px$/.exec(raw.trim())?.[1];
  return Number(parsed) || 12; // 12 = 原 ZWt 默认值
}

/** 订阅字号变化并同步到编辑器（原 $V，行 178865-178867）
 *
 *  必须订阅 connection 的 fontSizeRecalcEvents:原版发射端与订阅端共用同一个 WPe 实例
 *  (@3442348 建、@3442906 发射、@3443156 订阅)。还原时拆成了两个互不相通的对象 ——
 *  本地 editorFontSizeSignal 有订阅无发射,connection 侧有发射无订阅,
 *  于是改编辑器字号后**已打开**的 diff 弹窗字号不跟随、必须重开,且零报错零日志。 */
function subscribeEditorFontSize(editor: MonacoDiffEditor): () => void {
  return fontSizeRecalcEvents.subscribe((size) =>
    editor.updateOptions({ fontSize: size }),
  );
}

// ── Monaco 主题跟随 VSCode 主题（原 TEe 265693 / eA 265704）──

/** body class → monaco 主题名（原 TEe，行 265693-265698） */
function bodyThemeFromClassList(classList: DOMTokenList): string {
  if (classList.contains("vscode-high-contrast-light")) return "hc-light";
  if (classList.contains("vscode-high-contrast")) return "hc-black";
  if (classList.contains("vscode-light")) return "vs";
  return "vs-dark";
}

/** 监听 body class 变化并切换 monaco 主题（原 eA，行 265704-265715） */
function useMonacoThemeEffect(setTheme: (theme: string) => void): void {
  useEffect(() => {
    function apply() {
      setTheme(bodyThemeFromClassList(document.body.classList));
    }
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, [setTheme]);
}

// ── 滚动辅助（原 Y1 265103 / xg 265104 / Cre+D7 265153-265158）──

/** 距底部阈值（原 Y1，行 265103） */
const SCROLL_BOTTOM_THRESHOLD = 50;

/** 元素滚动内容距底部的像素数（原 xg，行 265104-265106） */
function scrollDistanceFromBottom(element: HTMLElement): number {
  return element.scrollHeight - element.scrollTop - element.clientHeight;
}

/**
 * 「滚动容器正在自动滚动（settling）」标记表（原 Cre WeakMap，行 265153；
 * 写方为滚动沉降 hook A7t 行 265192 —— 本模块只读）。
 */
const scrollSettlingFlags = new WeakMap<HTMLElement, { current: boolean }>();

/** 是否正在自动滚动中（原 D7，行 265156-265158） */
function isScrollSettling(element: HTMLElement | null): boolean {
  return scrollSettlingFlags.get(element as HTMLElement)?.current ?? false;
}

// ── 可点击容器 props（原 NEt 266832 / tA 266851）──

/** 把回调包装成容器级点击/键盘激活 props（原 NEt，行 266832-266849） */
function clickableProps(onClick: () => void) {
  return {
    tabIndex: 0,
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      const { currentTarget, target } = event;
      if (!(target instanceof Element) || !currentTarget.contains(target))
        return;
      const inner = target.closest('button, [role="button"], a[href]');
      if (inner !== null && inner !== currentTarget && currentTarget.contains(inner))
        return;
      onClick();
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) onClick();
      }
    },
    style: { cursor: "pointer" } as const,
  };
}

/** 可选回调的 role=button aria props（原 tA，行 266851-266857） */
function buttonAriaProps(
  onClick: (() => void) | undefined,
  label?: string,
): Record<string, unknown> {
  if (!onClick) return {};
  return {
    role: "button",
    ...(label !== undefined && { "aria-label": label }),
    ...clickableProps(onClick),
  };
}


/** 模态打开时注册内容元素，供全局焦点陷阱使用（原 CR，行 265588-265601）
 *
 *  必须落到 overlay.ts 的那份注册表:topOverlay() 只读 overlay 的 dynamicOverlays/staticOverlays,
 *  而本文件此前自造了一份 modalFocusRegistry —— 它只被 push/splice,**没有任何读者**
 *  (modalFocusRegistrySignal 的 emit 同样无人订阅),等于本弹窗从未登记过。
 *  后果:全屏 diff 打开时 topOverlay() 返回 undefined → PermissionCard 的 hasOverlay 恒假
 *  → 弹窗下方的权限卡不被 inert 冻结,仍可交互。原体 @255586-255601 的 Ioe 是唯一注册表。 */
function registerModalFocusTarget(
  ref: React.RefObject<HTMLElement | null>,
  active: boolean,
): void {
  useOverlayRegistration(ref, active);
}

// ════════════════════════════════════════════════════════════════════
// 样式模块（原 iA，行 268665-268674；styles.ts 无 s6OFow，本文件内联）
// ════════════════════════════════════════════════════════════════════

export const stylesS6OFow = {
  diffEditorWrapper: "diffEditorWrapper_s6OFow",
  diffEditorContainer: "diffEditorContainer_s6OFow",
  "codicon-light-bulb": "codicon-light-bulb_s6OFow",
  "codicon-diff-insert": "codicon-diff-insert_s6OFow",
  "codicon-diff-remove": "codicon-diff-remove_s6OFow",
  truncationGradient: "truncationGradient_s6OFow",
  clickOverlay: "clickOverlay_s6OFow",
  expandButton: "expandButton_s6OFow",
} as const;
const iA = stylesS6OFow;

// ════════════════════════════════════════════════════════════════════
// ModalDiff 上下文（原 jEt 268632 / qEt 268633-268646 / xse 268646-268650）
// ════════════════════════════════════════════════════════════════════

export interface ModalDiffOpenRequest {
  original: string;
  modified: string;
  language?: string;
  filePath?: string;
}

export interface ModalDiffModalState {
  isOpen: boolean;
  original: string;
  modified: string;
  language?: string;
  filePath?: string;
}

/** 原 jEt = sk(void 0)，行 268632 */
const ModalDiffContext = createContext<{
  modalState: ModalDiffModalState;
  openModal: (request: ModalDiffOpenRequest) => void;
  closeModal: () => void;
} | undefined>(undefined);

/** 原 qEt，行 268633-268646 */
export function ModalDiffProvider({ children }: { children: ReactNode }) {
  const [modalState, setModalState] = useState<ModalDiffModalState>({
    isOpen: false,
    original: "",
    modified: "",
  });
  const openModal = useCallback((request: ModalDiffOpenRequest) => {
    setModalState({ isOpen: true, ...request });
  }, []);
  const closeModal = useCallback(() => {
    setModalState((prev) => ({ ...prev, isOpen: false }));
  }, []);
  return (
    <ModalDiffContext.Provider
      value={{ modalState, openModal, closeModal }}
    >
      {children}
    </ModalDiffContext.Provider>
  );
}

/** 原 xse = ak(jEt)，行 268646-268650 */
export function useModalDiff() {
  const context = useContext(ModalDiffContext);
  if (context === undefined)
    throw Error("useModalDiff must be used within a ModalDiffProvider");
  return context;
}

// ════════════════════════════════════════════════════════════════════
// diff 编辑器辅助（原 eIe 268655 / tIe 268659 / KEt 268661 / GEt 268663）
// ════════════════════════════════════════════════════════════════════

/** 宽度是否足以并排渲染（带阈值回滞：wide=true 时用 876，否则 900）（原 eIe） */
function isWideEnough(width: number, wasWide = false): boolean {
  return wasWide ? width > 876 : width > 900;
}

/** diff 编辑器选项（原 tIe，行 268659） */
function diffEditorViewOptions(renderSideBySide: boolean) {
  return {
    renderSideBySide,
    useInlineViewWhenSpaceIsLimited: false,
  };
}

/** 两编辑器内容高度取最大（原 KEt） */
function maxContentHeight(a: number, b: number): number {
  return Math.max(a, b);
}

/** 计算折叠高度：上限 200px，超出即截断（原 GEt，行 268663） */
function computeCollapsedHeight(contentHeight: number): {
  height: number;
  truncated: boolean;
} {
  const exact = Math.max(0, Math.ceil(contentHeight));
  const height = Math.min(200, exact + 20);
  return { height, truncated: exact > height };
}

// ════════════════════════════════════════════════════════════════════
// DiffEditorInline（原 ZEt，行 268676-268806）
// ════════════════════════════════════════════════════════════════════

export interface DiffEditorInlineProps {
  original: string;
  modified: string;
  language?: string;
  filePath?: string;
}

const MONACO_IME_FIX_STYLE = `
.monaco-editor .ime-text-area {
  min-width: 0 !important;
  min-height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  position: absolute !important;
  outline: none !important;
  resize: none !important;
  border: none !important;
  overflow: hidden !important;
  color: transparent !important;
  background: transparent !important;
  background-color: transparent !important;
  z-index: -10 !important;
  opacity: 0 !important;
}
.monaco-editor .native-edit-context {
  margin: 0 !important;
  padding: 0 !important;
  position: absolute !important;
  overflow-y: scroll !important;
  scrollbar-width: none !important;
  z-index: -10 !important;
  white-space: pre-wrap !important;
}
.monaco-editor .insert-sign,
.monaco-diff-editor .insert-sign,
.monaco-editor .delete-sign,
.monaco-diff-editor .delete-sign,
.monaco-diff-editor .gutter-item-action,
.monaco-diff-editor .margin-view-overlays .codicon,
.codicon-diff-insert::before,
.codicon-diff-remove::before {
  content: "" !important;
  display: none !important;
  visibility: hidden !important;
  opacity: 0 !important;
  width: 0 !important;
  height: 0 !important;
  font-size: 0 !important;
  pointer-events: none !important;
}
`;

function ensureMonacoImeFixStyle(): void {
  if (typeof document === "undefined") return;
  const id = "monaco-ime-fix-style";
  if (document.getElementById(id)) return;
  const el = document.createElement("style");
  el.id = id;
  el.textContent = MONACO_IME_FIX_STYLE;
  document.head.appendChild(el);
}

export function DiffEditorInline({
  original,
  modified,
  language = "plaintext",
  filePath,
}: DiffEditorInlineProps) {
  ensureMonacoImeFixStyle();
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<MonacoDiffEditor | null>(null);
  const modelsRef = useRef<{
    original: MonacoITextModel | null;
    modified: MonacoITextModel | null;
  }>({ original: null, modified: null });
  const [truncated, setTruncated] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { openModal } = useModalDiff();
  useMonacoThemeEffect(Zc.setTheme);

  // 向上找第一个可滚动祖先（原 f）
  const findScrollableParent = (element: HTMLElement | null) => {
    let parent = element?.parentElement;
    while (parent) {
      const { overflowY } = getComputedStyle(parent);
      if (overflowY === "auto" || overflowY === "scroll") return parent;
      parent = parent.parentElement;
    }
    return null;
  };
  // 是否接近底部且未在自动滚动中（原 g）
  const isNearBottom = (element: HTMLElement) =>
    scrollDistanceFromBottom(element) < SCROLL_BOTTOM_THRESHOLD &&
    !isScrollSettling(element);
  // 若接近底部则在内容增高后跟随滚动（原 y）
  const scrollToBottomIfNear = () => {
    const scrollable = findScrollableParent(containerRef.current);
    if (scrollable && isNearBottom(scrollable))
      requestAnimationFrame(() => {
        if (!isScrollSettling(scrollable))
          scrollable.scrollTop = scrollable.scrollHeight;
      });
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let renderSideBySide = isWideEnough(container.clientWidth);
    const editor = Zc.createDiffEditor(container, {
      readOnly: true,
      ...diffEditorViewOptions(renderSideBySide),
      renderOverviewRuler: false,
      scrollBeyondLastLine: false,
      minimap: { enabled: false },
      automaticLayout: true,
      fontSize: editorFontSize(),
      lineNumbers: "off",
      glyphMargin: false,
      lightbulb: { enabled: Zc.ShowLightbulbIconMode.Off },
      wordWrap: "on",
      wrappingIndent: "same",
      hideUnchangedRegions: { enabled: false },
      renderIndicators: false,
      renderMarginRevertIcon: false,
      renderGutterMenu: false,
      scrollbar: {
        vertical: "hidden",
        horizontal: "hidden",
        verticalScrollbarSize: 0,
        handleMouseWheel: false,
      },
    });
    editorRef.current = editor;
    const originalEditor = editor.getOriginalEditor();
    const modifiedEditor = editor.getModifiedEditor();

    // 内容高度变化 → 更新折叠高度（原 E）
    const updateHeight = () => {
      const { height, truncated: isTruncated } = computeCollapsedHeight(
        maxContentHeight(
          originalEditor.getContentHeight(),
          modifiedEditor.getContentHeight(),
        ),
      );
      setTruncated(isTruncated);
      if (container.style.height !== `${height}px`) {
        scrollToBottomIfNear();
        container.style.height = `${height}px`;
      }
    };

    const disposables = [
      editor.onDidChangeModel(updateHeight),
      editor.onDidUpdateDiff(updateHeight),
      ...[originalEditor, modifiedEditor].map((ed) =>
        ed.onDidContentSizeChange((event) => {
          if (event.contentHeightChanged) updateHeight();
        }),
      ),
    ];

    // 宽度跨越并排阈值时切换视图（原 ResizeObserver L）
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextWide = isWideEnough(entry.contentRect.width, renderSideBySide);
        if (nextWide === renderSideBySide) continue;
        renderSideBySide = nextWide;
        editor.updateOptions(diffEditorViewOptions(renderSideBySide));
        updateHeight();
      }
    });
    resizeObserver.observe(container);

    const unsubscribeFontSize = subscribeEditorFontSize(editor);
    return () => {
      unsubscribeFontSize();
      resizeObserver.disconnect();
      for (const disposable of disposables) disposable.dispose();
      editor.dispose();
      if (modelsRef.current.original) modelsRef.current.original.dispose();
      if (modelsRef.current.modified) modelsRef.current.modified.dispose();
      modelsRef.current = { original: null, modified: null };
    };
  }, []);

  useEffect(() => {
    if (!editorRef.current) return;
    let resolvedLanguage = language;
    if (filePath && language === "plaintext") {
      // 用空模型从文件路径探测语言 id（探测后立即释放）
      const probe = Zc.createModel("", undefined, lB.file(filePath));
      resolvedLanguage = probe.getLanguageId();
      probe.dispose();
    }
    if (modelsRef.current.original) {
      modelsRef.current.original.setValue(original);
      Zc.setModelLanguage(modelsRef.current.original, resolvedLanguage);
    } else {
      modelsRef.current.original = Zc.createModel(original, resolvedLanguage);
    }
    if (modelsRef.current.modified) {
      modelsRef.current.modified.setValue(modified);
      Zc.setModelLanguage(modelsRef.current.modified, resolvedLanguage);
    } else {
      modelsRef.current.modified = Zc.createModel(modified, resolvedLanguage);
    }
    editorRef.current.setModel({
      original: modelsRef.current.original,
      modified: modelsRef.current.modified,
    });
    try {
      editorRef.current.layout();
    } catch {}
  }, [original, modified, language, filePath]);

  // 点击展开为模态（原 b）
  const expand = () => {
    openModal({ original, modified, language, filePath });
  };

  return (
    <div
      className={iA.diffEditorWrapper}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div ref={containerRef} className={iA.diffEditorContainer} />
      {truncated && <div className={iA.truncationGradient} />}
      <div
        className={iA.clickOverlay}
        {...buttonAriaProps(expand, "Click to expand")}
        onFocus={(event) =>
          setFocused(event.currentTarget.matches(":focus-visible"))
        }
        onBlur={() => setFocused(false)}
      >
        {(hovered || focused) && (
          <div className={iA.expandButton}>Click to expand</div>
        )}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// 图标按钮 / 关闭按钮（原 PEt 267196 / Kxn→eu 254930-254951 / Lc 267214）
// ════════════════════════════════════════════════════════════════════

interface IconButtonProps {
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel: string;
  children?: ReactNode;
  /** 16 或 20（默认 20） */
  iconSize?: number;
  title?: string;
  disabled?: boolean;
  ariaExpanded?: boolean;
}

/** 通用图标按钮（原 PEt，行 267196-267213；AppShell 中别名 za） */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { onClick, ariaLabel, children, iconSize, title, disabled, ariaExpanded },
    ref,
  ) {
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
  },
);

interface CloseIconProps {
  title?: string;
  titleId?: string;
  width?: number;
  height?: number;
  className?: string;
}

/** heroicons XMark（20×20）（原 Kxn = Vt(Kxn)，别名 eu，行 254930-254951） */
export const CloseIcon = forwardRef<SVGSVGElement, CloseIconProps>(
  function CloseIcon({ title, titleId, ...rest }, ref) {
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
        <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
      </svg>
    );
  },
);

/** 弹窗关闭按钮（原 Lc，行 267214-267222） */
export const CloseButton = forwardRef<
  HTMLButtonElement,
  { onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void }
>(function CloseButton({ onClick }, ref) {
  return (
    <IconButton ref={ref} onClick={onClick} ariaLabel="Close">
      <CloseIcon />
    </IconButton>
  );
});

// ════════════════════════════════════════════════════════════════════
// ModalDiffDialog（原 PIt，行 271665-271778）
// ════════════════════════════════════════════════════════════════════

export function ModalDiffDialog() {
  const { modalState, closeModal } = useModalDiff();
  useMonacoThemeEffect(Zc.setTheme);
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const modalContentRef = useRef<HTMLDivElement>(null);
  registerModalFocusTarget(modalContentRef, modalState.isOpen);
  const titleId = useId();
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const editorRef = useRef<MonacoDiffEditor | null>(null);
  const modelsRef = useRef<{
    original: MonacoITextModel | null;
    modified: MonacoITextModel | null;
  }>({ original: null, modified: null });
  // 仅挂在 document 的捕获监听上，故为 DOM KeyboardEvent
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key === "Escape") {
      closeModal();
      event.preventDefault();
    }
  }, [closeModal]);
  const handleBackdropClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) closeModal();
    },
    [closeModal],
  );

  // Esc 捕获 + 锁 body 滚动
  useEffect(() => {
    if (modalState.isOpen) {
      document.addEventListener("keydown", handleKeyDown, true);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.body.style.overflow = "";
    };
  }, [modalState.isOpen, handleKeyDown]);

  // 打开时聚焦弹窗，关闭时还原先前焦点
  useEffect(() => {
    if (!modalState.isOpen) return;
    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeButtonRef.current?.focus();
    return () => {
      const previous = previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [modalState.isOpen]);

  // 创建并排 diff 编辑器
  useEffect(() => {
    ensureMonacoImeFixStyle();
    if (!editorContainerRef.current || !modalState.isOpen) return;
    const editor = Zc.createDiffEditor(editorContainerRef.current, {
      readOnly: true,
      renderSideBySide: true,
      renderOverviewRuler: true,
      scrollBeyondLastLine: false,
      minimap: { enabled: false },
      automaticLayout: true,
      fontSize: editorFontSize(),
      lineNumbers: "off",
      glyphMargin: false,
      wordWrap: "on",
      wrappingIndent: "same",
      hideUnchangedRegions: { enabled: false },
      renderIndicators: false,
      renderMarginRevertIcon: false,
      renderGutterMenu: false,
      scrollbar: { vertical: "auto", horizontal: "auto" },
    });
    editorRef.current = editor;
    const unsubscribeFontSize = subscribeEditorFontSize(editor);
    return () => {
      unsubscribeFontSize();
      editor.dispose();
      if (modelsRef.current.original) modelsRef.current.original.dispose();
      if (modelsRef.current.modified) modelsRef.current.modified.dispose();
      modelsRef.current = { original: null, modified: null };
    };
  }, [modalState.isOpen]);

  // 写入 original/modified 模型（语言按文件路径探测）
  useEffect(() => {
    if (!editorRef.current || !modalState.isOpen) return;
    let resolvedLanguage = modalState.language || "plaintext";
    if (
      modalState.filePath &&
      (!modalState.language || modalState.language === "plaintext")
    ) {
      const probe = Zc.createModel(
        "",
        undefined,
        lB.file(modalState.filePath),
      );
      resolvedLanguage = probe.getLanguageId();
      probe.dispose();
    }
    if (modelsRef.current.original) {
      modelsRef.current.original.setValue(modalState.original);
      Zc.setModelLanguage(modelsRef.current.original, resolvedLanguage);
    } else {
      modelsRef.current.original = Zc.createModel(
        modalState.original,
        resolvedLanguage,
      );
    }
    if (modelsRef.current.modified) {
      modelsRef.current.modified.setValue(modalState.modified);
      Zc.setModelLanguage(modelsRef.current.modified, resolvedLanguage);
    } else {
      modelsRef.current.modified = Zc.createModel(
        modalState.modified,
        resolvedLanguage,
      );
    }
    editorRef.current.setModel({
      original: modelsRef.current.original,
      modified: modelsRef.current.modified,
    });
  }, [modalState]);

  if (!modalState.isOpen) return null;
  // Jb = createPortal → document.body（原行 271760）
  return createPortal(
    <div className={pA.modalBackdrop} onClick={handleBackdropClick}>
      <div
        ref={modalContentRef}
        className={pA.modalContent}
        role="dialog"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className={pA.modalHeader}>
          <div id={titleId} className={pA.modalTitle}>
            {modalState.filePath ? `${modalState.filePath}` : "Diff View"}
          </div>
          <CloseButton ref={closeButtonRef} onClick={closeModal} />
        </div>
        <div ref={editorContainerRef} className={pA.diffEditorContainer} />
      </div>
    </div>,
    document.body,
  );
}
