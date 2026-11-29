/**
 * 引擎面板树的渲染层（原 webview/index.js @5379147-5383000）
 *
 * `EngineTreeView` 是原 `uy`：把净化后的树画成 DOM，并把插件的交互回调绑好；
 * `EngineNodes`/`EngineNodeView` 是原 `IW`/`xRt` 的节点分派器（10 类节点）。
 *
 * 与原版一致的三条硬约束：
 *  1. 树里出现 `engine` 引用时，真正的「自己那块」用外部的 `own` 兜底节点占位
 *     （`EngineOwnSlot` = 原 `CRt`，数据从 `EngineOwnContext` 取，避免 props 深穿）；
 *  2. `Button`/`Link` 的点击先 `preventDefault` 再回调，`Link` 只打开已过白名单的 href；
 *  3. 焦点进入树时把它滚进可视区（原 `_Rt`/`gLn`），键盘用户才看得见自己落在哪。
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { paintSvg, type ParsedSvg } from "../engineSvg";
import { DH } from "./MarkdownRenderer";
import {
  boxStyle,
  looksLikeMarkdown,
  markdownLink,
  textStyle,
  type MarkdownLinkDecision,
} from "../engineStyle";
import {
  hasEngineNode,
  safeHref,
  MAX_HREF_CHARS,
  type EngineButton,
  type EngineInput,
  type EngineMarkdown,
  type EnginePress,
  type EngineSelect,
  type EngineSvg,
  type EngineTreeNode,
} from "../engineTree";

/** 原 ss：引擎节点用到的 CSS 模块类名（样式表里已全量存在） */
export const ENGINE_CSS = {
  root: "root_HKVJBw",
  box: "box_HKVJBw",
  text: "text_HKVJBw",
  own: "own_HKVJBw",
  cut: "cut_HKVJBw",
  link: "link_HKVJBw",
  linkButton: "linkButton_HKVJBw",
  code: "code_HKVJBw",
  button: "button_HKVJBw",
  buttonDim: "buttonDim_HKVJBw",
  dim: "dim_HKVJBw",
  markdownPlain: "markdownPlain_HKVJBw",
  field: "field_HKVJBw",
  input: "input_HKVJBw",
  select: "select_HKVJBw",
  svg: "svg_HKVJBw",
} as const;

/** 原 ay.root：富文本 Markdown 的根类名 */
const MARKDOWN_ROOT = "root_-a7MRw";

/** 原 sy：press 之外还带上节点内的 key /（Markdown 链接的）href */
export type EnginePressPayload = EnginePress & { key?: string; href?: string };

export interface EngineTreeHandlers {
  onPress: (press: EnginePressPayload) => void;
  onInput: (
    press: EnginePressPayload,
    kind: "change" | "submit",
    value: string,
  ) => Promise<unknown>;
  inputsAnswered: () => { now: number; whenAsked: number };
  onSelect: (press: EnginePressPayload, value: string) => void;
  onOpenUrl: (url: string) => void;
  owner: string;
}

/** 原 yRt：`own` 兜底节点（引擎行里那块留给主应用的区域） */
const EngineOwnContext = createContext<ReactNode>(null);

/** 原 yLn —— 节点 key：可交互节点用 press 身份稳定，其余用位置 */
function nodeKey(node: EngineTreeNode, index: number): string {
  if (typeof node === "string") return `at:${index}`;
  switch (node.type) {
    case "Button":
    case "Input":
    case "Select":
      return `key:${node.press.plugin}:${node.key}`;
    case "Markdown":
      return node.key === undefined ? `at:${index}` : `key:${node.press?.plugin ?? ""}:${node.key}`;
    case "engine":
      return "engine";
    default:
      return `at:${index}`;
  }
}

function stopEvent(event: { preventDefault(): void; stopPropagation(): void }): void {
  event.preventDefault();
  event.stopPropagation();
}

/** gLn —— 这层元素自己会滚动吗 */
function scrolls(parent: HTMLElement): boolean {
  const overflowY = parent.ownerDocument.defaultView?.getComputedStyle(parent).overflowY;
  return (overflowY === "auto" || overflowY === "scroll") && parent.scrollHeight > parent.clientHeight;
}

/** _Rt @5379077 —— 焦点进入树时，把焦点元素滚进最近的滚动容器 */
function keepFocusInView(root: HTMLElement, target: HTMLElement): void {
  if (target === root || !root.contains(target)) return;
  let parent = target.parentElement;
  while (parent !== null && !scrolls(parent)) {
    parent = parent === root.parentElement ? null : parent.parentElement;
  }
  if (parent === null) return;
  const box = parent.getBoundingClientRect();
  const focused = target.getBoundingClientRect();
  if (focused.top < box.top) parent.scrollTop -= box.top - focused.top;
  else if (focused.bottom > box.bottom) {
    parent.scrollTop += Math.min(focused.bottom - box.bottom, box.top - focused.top);
  }
}

/** CRt —— engine 引用处渲染的「自己那块」 */
function EngineOwnSlot(): ReactNode {
  const own = useContext(EngineOwnContext);
  return own === null ? null : (
    <div className={ENGINE_CSS.own} data-engine-own="">
      {own}
    </div>
  );
}

/** bLn —— 树里任意位置有 engine 引用就在末尾补一个 own 槽 */
function EngineOwnTail({ tree }: { tree: EngineTreeNode }): ReactNode {
  return hasEngineNode(tree) ? <EngineOwnSlot /> : null;
}

/* ── 输入框状态机（原 mRt/xLe/gRt/bRt/vRt） ── */

interface ToldEdit {
  text: string;
  sent: number | undefined;
  answered: number | undefined;
}
interface InputState {
  text: string;
  drawn: string | undefined;
  told: ToldEdit[];
}

/** mRt */
function initialInputState(value: string | undefined): InputState {
  return { text: value ?? "", drawn: value, told: [] };
}

/** xLe —— 记录一次本地编辑（最近的 256 条） */
function recordEdit(state: InputState, text: string, sent: number | undefined): InputState {
  return {
    ...state,
    text,
    told:
      sent === undefined
        ? state.told
        : [...state.told, { text, sent, answered: undefined }].slice(-256),
  };
}

/** gRt —— 标记某次发送已被引擎答回 */
function markAnswered(state: InputState, sent: number, answered: number): InputState {
  return {
    ...state,
    told: state.told.map((edit) => (edit.sent === sent ? { ...edit, answered } : edit)),
  };
}

/** bRt —— 引擎回填新值时，找出没被答回的编辑链**
 * （引擎自己的重绘不能盖掉用户正在打的字） */
function reconcileInput(state: InputState, value: string | undefined, isComposing: boolean, answeredUpTo: number): InputState {
  const firstOpen = state.told.findIndex(
    (edit) => edit.answered === undefined || edit.answered > answeredUpTo,
  );
  const recent = firstOpen < 0 ? [] : state.told.slice(Math.max(0, firstOpen - 1));
  if (value === state.drawn) return { ...state, told: recent };
  const sameAsTold = recent.findIndex((edit) => edit.text === value);
  if (sameAsTold >= 0) return { ...state, drawn: value, told: recent.slice(sameAsTold + 1) };
  return isComposing ? { ...state, drawn: value, told: recent } : initialInputState(value);
}

/** vRt —— 提交后清空（值没变的话） */
function clearIfUnchanged(state: InputState, submitted: string): InputState {
  return state.text === submitted ? { ...state, text: "" } : state;
}

/** vLn —— Input 节点 */
function EngineInputField({
  node,
  handlers,
}: {
  node: EngineInput;
  handlers: EngineTreeHandlers;
}): ReactNode {
  const [state, setState] = useState<InputState>(() => initialInputState(node.value));
  const isComposing = useRef(false);
  const isSubmitting = useRef(false);
  const editSeq = useRef(0);
  useEffect(() => {
    const { whenAsked } = handlers.inputsAnswered();
    setState((current) => reconcileInput(current, node.value, isComposing.current, whenAsked));
  }, [node.value, handlers]);
  const press = { ...node.press, key: node.key };
  const pushChange = (text: string): void => {
    const seq = (editSeq.current += 1);
    setState((current) => recordEdit(current, text, seq));
    void handlers.onInput(press, "change", text).then(() => {
      const { now } = handlers.inputsAnswered();
      setState((current) => markAnswered(current, seq, now));
    });
  };
  return (
    <form
      className={ENGINE_CSS.field}
      onSubmit={(event) => {
        event.preventDefault();
        if (isSubmitting.current) return;
        isSubmitting.current = true;
        const submitted = state.text;
        void handlers.onInput(press, "submit", submitted).then((accepted) => {
          isSubmitting.current = false;
          if (accepted) setState((current) => clearIfUnchanged(current, submitted));
        });
      }}
    >
      {node.label ? <span>{node.label}</span> : null}
      <input
        className={ENGINE_CSS.input}
        placeholder={node.placeholder}
        aria-label={node.label ?? node.placeholder ?? "Plugin field"}
        maxLength={16384}
        value={state.text}
        data-press-key={node.key}
        onChange={(event) => {
          const text = event.target.value;
          if (isComposing.current) setState((current) => recordEdit(current, text, undefined));
          else pushChange(text);
        }}
        onCompositionStart={() => {
          isComposing.current = true;
        }}
        onCompositionEnd={(event) => {
          isComposing.current = false;
          pushChange(event.currentTarget.value);
        }}
      />
      {node.submitLabel ? (
        <button type="submit" className={ENGINE_CSS.button}>
          {node.submitLabel}
        </button>
      ) : null}
    </form>
  );
}

/** _Ln —— Select 节点 */
function EngineSelectField({
  node,
  handlers,
}: {
  node: EngineSelect;
  handlers: EngineTreeHandlers;
}): ReactNode {
  const [value, setValue] = useState(node.value ?? node.options[0]?.value);
  const drawn = useRef(node.value);
  useEffect(() => {
    if (node.value !== drawn.current) {
      drawn.current = node.value;
      setValue(node.value ?? node.options[0]?.value);
    }
  }, [node.value, node.options]);
  return (
    <label className={ENGINE_CSS.field}>
      {node.label ? <span>{node.label}</span> : null}
      <select
        className={ENGINE_CSS.select}
        aria-label={node.label ?? "Plugin choice"}
        value={value}
        data-press-key={node.key}
        onChange={(event) => {
          setValue(event.target.value);
          handlers.onSelect({ ...node.press, key: node.key }, event.target.value);
        }}
      >
        {node.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** zTt —— Markdown 节点：能当纯文本就当纯文本，值得富文本才走 DH */
function EngineMarkdownView({
  node,
  handlers,
}: {
  node: EngineMarkdown;
  handlers: EngineTreeHandlers;
}): ReactNode {
  const plain = (
    <div
      className={`${ENGINE_CSS.markdownPlain} ${node.isDim ? ENGINE_CSS.dim : ""}`}
      data-engine-markdown="plain"
    >
      {node.text}
    </div>
  );
  if (!looksLikeMarkdown(node.text)) return plain;
  const decide = (href: string | undefined): MarkdownLinkDecision | undefined =>
    markdownLink(href, node.pressableLinks, safeHref, MAX_HREF_CHARS);
  const follow = (href: string): void => {
    const decision = decide(href);
    if (decision === undefined) return;
    if (decision.kind === "open") handlers.onOpenUrl(decision.href);
    else if (node.press !== undefined) {
      handlers.onPress({
        ...node.press,
        ...(node.key !== undefined && { key: node.key }),
        href: decision.href,
      });
    }
  };
  return (
    <div
      className={`${MARKDOWN_ROOT} ${node.isDim ? ENGINE_CSS.dim : ""}`}
      data-engine-markdown=""
    >
      <DH
        skipHtml
        urlTransform={(url: string) => url}
        components={{
          a: ({ href, children }: { href?: string; children?: ReactNode }) => {
            const decision = decide(href);
            if (decision === undefined) return <span>{children}</span>;
            if (decision.kind === "press") {
              return (
                <button
                  type="button"
                  className={ENGINE_CSS.linkButton}
                  title={decision.href}
                  onClick={(event) => {
                    event.stopPropagation();
                    follow(href as string);
                  }}
                >
                  {children}
                </button>
              );
            }
            return (
              <a
                className={ENGINE_CSS.link}
                href={decision.href}
                title={decision.href}
                rel="noopener noreferrer"
                onClick={(event) => {
                  event.preventDefault();
                  follow(href as string);
                }}
              >
                {children}
              </a>
            );
          },
          img: ({ alt }: { alt?: string }) => <span>{alt}</span>,
        }}
      >
        {node.text}
      </DH>
    </div>
  );
}

/** lRt —— Svg 节点（净化未接入时只留 alt 文本，绝不直接内联插件给的标记） */
/**
 * 原 `lRt` @5369800 + `cRt` —— 插件矢量图的真渲染。
 *
 * 插件给的是 SVG 源码，这里在**测量到真实盒子之后**才拼 `data:` URL（`qTt`）：
 * 先把 `width`/`height` 换成本地盒子的像素值，再按需要补 `viewBox` +
 * `preserveAspectRatio="none"`，并把当前主题的 `color`/`font-family` 注入（仅当插件
 * 自己没写这两个属性，见 `ParsedSvg.takes`）。因此主题切换/容器缩放都会重画一遍。
 *
 * 与 `cRt` 相同的一点：绘制是惰性的——先按 natural 尺寸占位，盒子量到后再换 src，
 * 避免首次渲染时拿到 0×0 的盒子把图压扁。
 */
export function EngineSvgImage({
  parsed,
  alt,
  width,
  height,
}: {
  parsed: ParsedSvg;
  alt: string;
  width: number | undefined;
  height: number | undefined;
}): ReactNode {
  const ref = useRef<HTMLImageElement | null>(null);
  const [box, setBox] = useState<{ width: number; height: number; color: string; font: string }>();
  useEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    const measure = (): void => {
      const style = getComputedStyle(element);
      const measuredWidth = Math.max(
        0,
        element.clientWidth ||
          (typeof width === "number" ? width : Math.round(parsed.natural.width)) ||
          0,
      );
      const measuredHeight = Math.max(
        0,
        element.clientHeight ||
          (typeof height === "number" ? height : Math.round(parsed.natural.height)) ||
          0,
      );
      if (measuredWidth <= 0 || measuredHeight <= 0) return;
      setBox((previous) =>
        previous !== undefined &&
        previous.width === measuredWidth &&
        previous.height === measuredHeight &&
        previous.color === style.color &&
        previous.font === style.fontFamily
          ? previous
          : {
              width: measuredWidth,
              height: measuredHeight,
              color: style.color,
              font: style.fontFamily,
            },
      );
    };
    measure();
    const resizes =
      typeof ResizeObserver === "function" ? new ResizeObserver(measure) : undefined;
    resizes?.observe(element);
    // 原 cRt 用 MutationObserver 盯主题类名变化；这里等价地盯 <html>/<body> 的 class 与 data-theme
    const themeWatch =
      typeof MutationObserver === "function" ? new MutationObserver(measure) : undefined;
    themeWatch?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });
    return () => {
      resizes?.disconnect();
      themeWatch?.disconnect();
    };
  }, [parsed, width, height]);
  const src = useMemo(
    () => (box === undefined ? undefined : paintSvg(parsed, box)),
    [parsed, box],
  );
  return (
    <img
      ref={ref}
      className={ENGINE_CSS.svg}
      src={src}
      alt={alt}
      width={width}
      height={height}
      style={{
        aspectRatio: parsed.natural.ratio === undefined ? undefined : String(parsed.natural.ratio),
        maxWidth: "100%",
      }}
    />
  );
}

function EngineSvgView({ node }: { node: EngineSvg }): ReactNode {
  if (node.svg === undefined) return <span className={ENGINE_CSS.text}>{node.alt}</span>;
  return <EngineSvgImage parsed={node.svg} alt={node.alt} width={node.width} height={node.height} />;
}

/** xRt —— 单节点分派 */
export function EngineNodeView({
  node,
  handlers,
}: {
  node: EngineTreeNode;
  handlers: EngineTreeHandlers;
}): ReactNode {
  if (typeof node === "string") return node;
  switch (node.type) {
    case "fragment":
      return <EngineNodes nodes={node.children} handlers={handlers} />;
    case "engine":
      return <EngineOwnSlot />;
    case "cut":
      return (
        <div className={ENGINE_CSS.cut} role="note">
          {`Drawing cut at this panel's limit of ${node.limit}`}
        </div>
      );
    case "Box":
      return (
        <div className={ENGINE_CSS.box} style={boxStyle(node.props)}>
          <EngineNodes nodes={node.children} handlers={handlers} />
        </div>
      );
    case "Text":
      return (
        <span className={ENGINE_CSS.text} style={textStyle(node.props)}>
          <EngineNodes nodes={node.children} handlers={handlers} />
        </span>
      );
    case "Link": {
      const href = node.href;
      const label = node.children.length > 0 ? node.children.join("") : (node.label ?? href ?? null);
      if (href === undefined) return <span className={ENGINE_CSS.text}>{label}</span>;
      return (
        <a
          className={ENGINE_CSS.link}
          href={href}
          title={href}
          rel="noopener noreferrer"
          onClick={(event) => {
            event.preventDefault();
            handlers.onOpenUrl(href);
          }}
        >
          {label}
        </a>
      );
    }
    case "Code":
      return (
        <pre className={ENGINE_CSS.code}>
          <code>{node.source}</code>
        </pre>
      );
    case "Button":
      return (
        <button
          type="button"
          className={node.isDim ? ENGINE_CSS.buttonDim : ENGINE_CSS.button}
          data-press-key={node.key}
          onClick={(event) => {
            stopEvent(event);
            handlers.onPress({ ...node.press, key: node.key });
          }}
        >
          {node.label ?? node.children.join("")}
        </button>
      );
    case "Input":
      return <EngineInputField node={node} handlers={handlers} />;
    case "Select":
      return <EngineSelectField node={node} handlers={handlers} />;
    case "Markdown":
      return <EngineMarkdownView node={node} handlers={handlers} />;
    case "Svg":
      return <EngineSvgView node={node} />;
    default:
      return null;
  }
}

/** IW —— 子节点列表（key 稳定，插件重绘不打散 DOM） */
export function EngineNodes({
  nodes,
  handlers,
}: {
  nodes: EngineTreeNode[];
  handlers: EngineTreeHandlers;
}): ReactNode {
  const seen = new Set<string>();
  return (
    <>
      {nodes.map((node, index) => {
        const candidate = nodeKey(node, index);
        const key = seen.has(candidate) ? `at:${index}` : candidate;
        seen.add(key);
        return <EngineNodeView key={key} node={node} handlers={handlers} />;
      })}
    </>
  );
}

/** uy @5379147 —— 引擎树容器：错误兜底 + 焦点滚入 + own 槽 */
export function EngineTreeView({
  tree,
  own = null,
  onPress,
  onInput,
  inputsAnswered,
  onSelect,
  onOpenUrl,
  owner,
}: {
  tree: EngineTreeNode;
  own?: ReactNode;
  onPress: (press: EnginePress & { key?: string }) => void;
  onInput: EngineTreeHandlers["onInput"];
  inputsAnswered: () => { now: number; whenAsked: number };
  onSelect: EngineTreeHandlers["onSelect"];
  onOpenUrl: (url: string) => void;
  owner: string;
}): ReactNode {
  const handlers = useMemo<EngineTreeHandlers>(
    () => ({ onPress, onInput, inputsAnswered, onSelect, onOpenUrl, owner }),
    [onPress, onInput, inputsAnswered, onSelect, onOpenUrl, owner],
  );
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const root = rootRef.current;
    const focused = document.activeElement;
    if (root === null || !(focused instanceof HTMLElement)) return;
    keepFocusInView(root, focused);
  }, [tree]);
  return (
    <div
      ref={rootRef}
      className={ENGINE_CSS.root}
      onFocus={(event) => keepFocusInView(event.currentTarget, event.target as HTMLElement)}
    >
      <EngineOwnContext.Provider value={own}>
        <EngineNodeView node={tree} handlers={handlers} />
        <EngineOwnTail tree={tree} />
      </EngineOwnContext.Provider>
    </div>
  );
}
