/**
 * IPt —— Output Styles 选择弹层(原版 webview 逆向还原,1:1 转写)。
 *
 * 主符号(restored/webview/index.pretty.js 行号):
 *   IPt @295042-295278 —— Output Styles 选择弹层(236L)
 *
 * 用途:composer 的 Output Styles 下拉列表(listbox)。isOpen 打开时渲染:
 *   - styleList(listbox,id=output-style-list):
 *     · availableStyles=undefined → loading 空态(Loading output styles…)
 *     · availableStyles=[] → 空态(No output styles available)
 *     · 有样式 → sectionHeader "Select an output style" + 每样式一行
 *       (aria-selected=currentStyle 命中、checkIcon 只在当前样式上渲染)
 *   - buildRowSection:仅当 availableStyles 与 onBuildCustomStyle 均在时
 *     渲染 "Build a custom style" 行(navRow 样式,› 箭头,aria-selected=false)
 *
 * 键盘语义(原版逐字):
 *   Escape → preventDefault + onClose;IME 组合中(isComposing/keyCode 229)忽略;
 *   目标不在弹层内且非 contentEditable 且非 document.body → 忽略;
 *   loading 态 → 仅 Enter(!shift) preventDefault;ArrowDown/ArrowUp 在
 *   [样式..., build] 选项环上移动(记 userNavigatedRef=true);
 *   Enter(!shift) → build 行激活时 onClose+onBuildCustomStyle,否则按
 *   激活样式名命中 availableStyles 才 onStyleSelected+onClose。
 *   focusout → relatedTarget 离开弹层且非 contentEditable → onClose。
 *   每次渲染:激活样式行(优先)或 build 行 scrollIntoView(instant/nearest)。
 *
 * 引用点(唯一,composer 区):@297136 m(IPt, { isOpen, onClose,
 *   availableStyles: outputStyleList.value ?? drawnClaudeConfig.available_output_styles,
 *   currentStyle: outputStyle.value ?? drawnClaudeConfig.output_style,
 *   onStyleSelected: (style) => setOutputStyle(style),
 *   onActiveOptionChange: de, onBuildCustomStyle: f })
 *   → availableStyles/currentStyle 皆为 string | undefined;onActiveOptionChange
 *   收到的是激活项的 DOM id(string)或 undefined(卸载时清理)。
 *
 * 同簇依赖(全部在本文件内转写并 export,与并行产物可能重复,集成时去重):
 *   uRe @295018 { kind:"build" }   hRe @295019 选项相等
 *   VMn @295025 "Build a custom style"
 *   $Mn @295027 样式名消毒(依赖 Lt @178734 / Ay @178739 / KWt @178733,
 *                一并转写;store.ts:439 另有一份私有同款)
 *   J5 @295034 "output-style-list"、CPt/SPt/kPt/pRe @295035-295038、EPt @295039
 *   Rb @255199 = hwn = Vt(uwn) @255173-255198 —— heroicon 对勾图标
 *
 * 样式(既有实现,直接 import,逐字核对一致):
 *   ru @286961 → ../../styles 的 stylesGCcFcA(menuPopup/styleList/sectionHeader/
 *                checkIcon/styleItem/styleLabel/activeStyleItem/buildRowSection/
 *                emptyState 九类逐字一致)
 *   Hu @286937 → ../../styles 的 commandMenu(本组件只用 navRow/navChevron)
 *
 * hooks 语义(全树约定,已核对别名声明 @146-183):
 *   G=useRef  B=useState  Z=useEffect  ut=useCallback  At=useMemo
 *   k/m=同一 createElement 工厂 kkt(254980-254981)——react-jsx automatic
 *   runtime,JSX 产物与原版两参 createElement 等价;me=Fragment(254979)
 *   Vt=forwardRef(146-148)。原版符号间的 Ae() 调用是 bundler 模块初始化
 *   副作用,非渲染行为,转写省略。
 */

import {
  Fragment,
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type SVGProps,
} from "react";

import { commandMenu as Hu, stylesGCcFcA as ru } from "../../styles";

/* ════════════════════════════════════════════════════════════════════
 * 文本消毒簇($Mn 的依赖,原 Lt @178733-178738 / Ay @178739-178758)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 KWt @178733 —— 双向控制符(段落分隔/隔离)集合 */
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * 原 Ay @178739 —— 递归深映射:字符串过 transform,数组/对象逐成员递归;
 * mapKeys(原 n,默认 false)为真时对象键也过 transform。
 */
function deepMapText<T>(value: T, transform: (text: string) => string, mapKeys = false): T {
  if (typeof value === "string") return transform(value) as unknown as T;
  if (Array.isArray(value)) return value.map((item) => deepMapText(item, transform, mapKeys)) as unknown as T;
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>))
      Object.defineProperty(out, mapKeys ? transform(key) : key, {
        value: deepMapText(val, transform, mapKeys),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    return out as unknown as T;
  }
  return value;
}

/** 原 Lt @178734 —— 深度消毒:递归把 KWt 双向控制符替换为 `\uXXXX`(大写十六进制) */
function escapeBidiControlsDeep<T>(value: T): T {
  return deepMapText(value, (text) =>
    text.replace(KWt, (matched) => `\\u${matched.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`),
  );
}

/* ════════════════════════════════════════════════════════════════════
 * Output Styles 弹层簇(原 @295018-295040,与 IPt 同模块)
 * ════════════════════════════════════════════════════════════════════ */

/** 弹层选项:样式项或 "Build a custom style" 行(原版无类型,由 hRe/uRe 用法还原) */
export type StylePopupOption = { kind: "style"; name: string } | { kind: "build" };

/** 原 uRe @295018 —— "Build a custom style" 行的选项哨兵 */
export const BUILD_OPTION: StylePopupOption = { kind: "build" };

/** 原 hRe @295019 —— 选项相等:null 相等性按 === ;build 只对 build;style 按 name */
export function isSameOption(option: StylePopupOption | null, current: StylePopupOption | null): boolean {
  if (option === null || current === null) return option === current;
  return option.kind === "build" ? current.kind === "build" : current.kind === "style" && option.name === current.name;
}

/** 原 VMn @295025 —— build 行文案 */
export const BUILD_CUSTOM_STYLE_LABEL = "Build a custom style";

/**
 * 原 $Mn @295027 —— 样式名消毒:先 Lt(双向控制符 → \uXXXX),再把
 * 不可见/可忽略字符与空白段替换为 `\u{hex}` 转义,首尾与连续空格一并钉死。
 */
export function sanitizeStyleDisplayName(name: string): string {
  return escapeBidiControlsDeep(name)
    .replace(
      /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\u2800]/gu,
      (matched) => `\\u{${matched.codePointAt(0)?.toString(16) ?? "?"}}`,
    )
    .replace(/^ +| +$| {2,}/g, (run) => "\\u{20}".repeat(run.length));
}

/** 原 J5 @295034 —— listbox 根 id */
export const STYLE_LIST_ID = "output-style-list";
/** 原 CPt @295035 —— sectionHeader id(有样式时作 aria-labelledby) */
export const SECTION_LABEL_ID = `${STYLE_LIST_ID}-label`;
/** 原 SPt @295036 —— loading 空态选项 id */
export const LOADING_OPTION_ID = `${STYLE_LIST_ID}-loading`;
/** 原 kPt @295037 —— 空列表空态选项 id */
export const EMPTY_OPTION_ID = `${STYLE_LIST_ID}-empty`;
/** 原 pRe @295038 —— build 行选项 id */
export const BUILD_OPTION_ID = `${STYLE_LIST_ID}-build`;

/** 原 EPt @295039 —— 第 index 个样式选项的 DOM id */
export function optionIdAt(index: number): string {
  return `${STYLE_LIST_ID}-option-${index}`;
}

/* ════════════════════════════════════════════════════════════════════
 * 对勾图标(原 Rb @255199 = hwn @255198 = Vt(uwn) @255173-255195)
 * IPt 唯一图标:当前样式行的 checkIcon。heroicon 24×24 描边 check。
 * ════════════════════════════════════════════════════════════════════ */

export type CheckIconProps = SVGProps<SVGSVGElement> & { title?: string; titleId?: string };

/** 原 uwn @255173 —— svg 基础属性在前、调用侧属性(Object.assign 后者)可覆盖 */
export const CheckIcon = forwardRef<SVGSVGElement, CheckIconProps>(function CheckIcon(
  { title, titleId, ...rest }: CheckIconProps,
  ref,
) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...rest}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
    </svg>
  );
});

/** 原 Rb @255199 —— hwn 的别名(IPt 引用名) */
export const Rb = CheckIcon;

/* ════════════════════════════════════════════════════════════════════
 * IPt 本体(原 @295042-295278)
 * ════════════════════════════════════════════════════════════════════ */

export interface IPtProps {
  isOpen: boolean; // 原 e
  onClose: () => void; // 原 t
  /** 样式名列表;undefined=加载中(loading 空态),[]=无样式(empty 空态) */
  availableStyles: string[] | undefined; // 原 n
  currentStyle: string | undefined; // 原 i
  onStyleSelected: (style: string) => void; // 原 o
  /** 激活选项 DOM id 上报(Loading/Empty/build/option-N;卸载时回 undefined) */
  onActiveOptionChange?: ((activeOptionId: string | undefined) => void) | undefined; // 原 r
  /** "Build a custom style" 行回调;缺省则不渲染该行 */
  onBuildCustomStyle?: (() => void) | undefined; // 原 s
}

/**
 * 原版键事件参数:document keydown 只收到原生 KeyboardEvent;原版体里
 * `"nativeEvent" in S ? S.nativeEvent : S` 的合成事件透传形态按字面保留。
 */
type PopupKeyEvent = KeyboardEvent & { nativeEvent?: KeyboardEvent };

export function IPt({
  isOpen, // 原 e
  onClose, // 原 t
  availableStyles, // 原 n
  currentStyle, // 原 i
  onStyleSelected, // 原 o
  onActiveOptionChange, // 原 r
  onBuildCustomStyle, // 原 s
}: IPtProps) {
  /** 当前激活选项(样式项或 build 行);null=无。原 a */
  const [activeOption, setActiveOption] = useState<StylePopupOption | null>(null); // 原 [a, l] = B(null)

  /** 选项列表:样式项(保持原顺序)+ 可选 build 行。原 c */
  const options = useMemo(() => {
    if (availableStyles === void 0) return [];
    const styleOptions = availableStyles.map((style): StylePopupOption => ({ kind: "style", name: style }));
    return onBuildCustomStyle ? [...styleOptions, BUILD_OPTION] : styleOptions;
  }, [availableStyles, onBuildCustomStyle]);

  /** 激活样式名(build 行或无激活时为 null)。原 d */
  const activeStyleName = activeOption?.kind === "style" ? activeOption.name : null;
  /** build 行是否激活。原 u */
  const buildRowActive = activeOption?.kind === "build";
  /** 激活样式在 availableStyles 里的下标(未激活/未收录为 -1)。原 h */
  const activeStyleIndex = activeStyleName === null ? -1 : (availableStyles?.indexOf(activeStyleName) ?? -1);
  /** 有样式可列。原 p */
  const hasStyles = availableStyles !== void 0 && availableStyles.length > 0;
  /** build 行是否可渲染(样式列表已在 + 回调在)。原 f */
  const isBuildRowAvailable = availableStyles !== void 0 && !!onBuildCustomStyle;
  /** 激活选项 DOM id(关=undefined;build 激活=build 行;否则按列表状态)。原 g */
  const activeOptionId = !isOpen
    ? void 0
    : isBuildRowAvailable && buildRowActive
      ? BUILD_OPTION_ID
      : availableStyles === void 0
        ? LOADING_OPTION_ID
        : !hasStyles
          ? EMPTY_OPTION_ID
          : activeStyleIndex >= 0
            ? optionIdAt(activeStyleIndex)
            : void 0;

  // 原 Z(r?.(g) @ [g, r]) —— 激活项 id 上报
  useEffect(() => {
    onActiveOptionChange?.(activeOptionId);
  }, [activeOptionId, onActiveOptionChange]);
  // 原 Z(() => () => r?.(void 0), [r]) —— 卸载清理
  useEffect(() => () => onActiveOptionChange?.(void 0), [onActiveOptionChange]);

  /** 弹层根(containsNode 判定用)。原 y */
  const popupRef = useRef<HTMLDivElement | null>(null);
  /** 激活样式行(滚动锚点)。原 b */
  const activeStyleItemRef = useRef<HTMLDivElement | null>(null);
  /** build 行(滚动锚点,样式行缺位时兜底)。原 _ */
  const buildRowRef = useRef<HTMLButtonElement | null>(null);
  /** 用户是否已把指针/焦点移上过选项(true 后打开期间不再以 currentStyle 回写激活项)。原 x */
  const userNavigatedRef = useRef(false);

  // 原 Z(x.current=!1 @ [e]) —— 打开时重置用户导航标记
  useEffect(() => {
    if (!isOpen) return;
    userNavigatedRef.current = false;
  }, [isOpen]);

  // 原 Z(同步激活项到 currentStyle @ [e, n, i]) —— 用户未动过才回写
  useEffect(() => {
    if (!isOpen || userNavigatedRef.current) return;
    const match = availableStyles?.find((style) => style === currentStyle);
    setActiveOption(match === void 0 ? null : { kind: "style", name: match });
  }, [isOpen, availableStyles, currentStyle]);

  /** 目标是否在弹层根内。原 w */
  const containsNode = useCallback(
    (node: EventTarget | null) => node instanceof Node && popupRef.current?.contains(node) === true,
    [],
  );

  /** 键盘导航/确认。原 C */
  const handleKeyDown = useCallback(
    (event: PopupKeyEvent) => {
      if (!isOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      // 原:let E = "nativeEvent" in S ? S.nativeEvent : S —— IME 组合输入守卫
      const sourceEvent = ("nativeEvent" in event ? event.nativeEvent : event) as KeyboardEvent;
      if (sourceEvent.isComposing || sourceEvent.keyCode === 229) return;
      const target = event.target;
      const editable = target instanceof HTMLElement && target.isContentEditable;
      if (target !== document.body && !editable && !containsNode(target)) return;
      if (availableStyles === void 0) {
        // loading 态:Enter 仅吞默认行为(不选择)
        if (event.key === "Enter" && !event.shiftKey) event.preventDefault();
        return;
      }
      if ((event.key === "ArrowDown" || event.key === "ArrowUp") && options.length > 0)
        userNavigatedRef.current = true;
      if (event.key === "ArrowDown" && options.length > 0) {
        event.preventDefault();
        const currentIndex = options.findIndex((option) => isSameOption(option, activeOption));
        const nextIndex = currentIndex < options.length - 1 ? currentIndex + 1 : 0;
        setActiveOption(options[nextIndex] ?? null);
        return;
      }
      if (event.key === "ArrowUp" && options.length > 0) {
        event.preventDefault();
        const currentIndex = options.findIndex((option) => isSameOption(option, activeOption));
        const nextIndex = currentIndex > 0 ? currentIndex - 1 : options.length - 1;
        setActiveOption(options[nextIndex] ?? null);
        return;
      }
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        if (buildRowActive && onBuildCustomStyle) {
          onClose();
          onBuildCustomStyle();
          return;
        }
        // 激活样式名必须命中列表才选择(未激活/未收录则不动作)
        const selected = availableStyles.find((style) => style === activeStyleName);
        if (selected !== void 0) {
          onStyleSelected(selected);
          onClose();
        }
        return;
      }
    },
    [isOpen, activeOption, activeStyleName, buildRowActive, availableStyles, options, containsNode, onClose, onStyleSelected, onBuildCustomStyle],
  );

  // 原 Z @ [e, C] —— document keydown 挂载/卸载(关态显式移除)
  useEffect(() => {
    if (!isOpen) {
      document.removeEventListener("keydown", handleKeyDown);
      return;
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleKeyDown]);

  // 原 Z @ [e, w, t] —— focusout:焦点离开弹层且非 contentEditable → 关
  useEffect(() => {
    if (!isOpen) return;
    function handleFocusOut(event: FocusEvent) {
      const related = event.relatedTarget;
      const editable = related instanceof HTMLElement && related.isContentEditable;
      if (related instanceof Node && !editable && !containsNode(related)) onClose();
    }
    document.addEventListener("focusout", handleFocusOut);
    return () => {
      document.removeEventListener("focusout", handleFocusOut);
    };
  }, [isOpen, containsNode, onClose]);

  // 原 Z(无依赖数组,每次渲染) —— 激活样式行(缺位时 build 行)滚入视野
  useEffect(() => {
    const target = activeStyleItemRef.current ?? buildRowRef.current;
    if (target) target.scrollIntoView({ behavior: "instant", block: "nearest" });
  });

  if (!isOpen) return null;

  return (
    <div ref={popupRef} className={ru.menuPopup}>
      <div
        className={ru.styleList}
        role="listbox"
        id={STYLE_LIST_ID}
        aria-labelledby={hasStyles ? SECTION_LABEL_ID : void 0}
        aria-label={hasStyles ? void 0 : "Select an output style"}
        aria-owns={isBuildRowAvailable ? BUILD_OPTION_ID : void 0}
      >
        {availableStyles === void 0 && (
          <div
            className={ru.emptyState}
            role="option"
            id={LOADING_OPTION_ID}
            aria-disabled="true"
            aria-selected={false}
          >
            Loading output styles…
          </div>
        )}
        {availableStyles !== void 0 && availableStyles.length === 0 && (
          <div
            className={ru.emptyState}
            role="option"
            id={EMPTY_OPTION_ID}
            aria-disabled="true"
            aria-selected={false}
          >
            No output styles available
          </div>
        )}
        {/* 原 k(me, { children: [sectionHeader, n.map(...)] });`n !== undefined`
            是纯 TS 收窄(p 已蕴含),不改变原版行为 */}
        {hasStyles && availableStyles !== undefined && (
          <Fragment>
            <div className={ru.sectionHeader} id={SECTION_LABEL_ID} role="presentation">
              Select an output style
            </div>
            {availableStyles.map((style, index) => (
              <div
                key={style}
                ref={style === activeStyleName ? activeStyleItemRef : null}
                id={optionIdAt(index)}
                role="option"
                aria-selected={currentStyle === style}
                className={`${ru.styleItem} ${style === activeStyleName ? ru.activeStyleItem : ""}`}
                onMouseMove={() => {
                  userNavigatedRef.current = true;
                  setActiveOption((prev) => {
                    const next: StylePopupOption = { kind: "style", name: style };
                    return isSameOption(prev, next) ? prev : next;
                  });
                }}
                onClick={() => {
                  onStyleSelected(style);
                  onClose();
                }}
              >
                <span className={ru.styleLabel}>{sanitizeStyleDisplayName(style)}</span>
                <div className={ru.checkIcon}>{currentStyle === style && <CheckIcon />}</div>
              </div>
            ))}
          </Fragment>
        )}
      </div>
      {availableStyles !== void 0 && onBuildCustomStyle && (
        <div className={ru.buildRowSection}>
          <button
            type="button"
            id={BUILD_OPTION_ID}
            role="option"
            aria-selected={false}
            ref={buildRowActive ? buildRowRef : null}
            className={`${ru.styleItem} ${Hu.navRow} ${buildRowActive ? ru.activeStyleItem : ""}`}
            onMouseMove={() => {
              userNavigatedRef.current = true;
              setActiveOption(BUILD_OPTION);
            }}
            onFocus={() => {
              userNavigatedRef.current = true;
              setActiveOption(BUILD_OPTION);
            }}
            onClick={() => {
              onClose();
              onBuildCustomStyle();
            }}
          >
            <span className={ru.styleLabel}>{BUILD_CUSTOM_STYLE_LABEL}</span>
            <span className={Hu.navChevron} aria-hidden="true">
              ›
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
