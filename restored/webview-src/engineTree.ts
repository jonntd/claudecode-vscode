/**
 * 引擎面板树管线（原 webview/index.js @5351xxx-5359xxx）
 *
 * 插件通过 `ui.render` 交回的树是完全不可信的：节点数、文本量、嵌套深度、图片数
 * 都有预算（gm），每个节点的 props/press 都要按类型各自的 zod schema 校验，链接还要
 * 过白名单（lae）。这一层把任意 JSON 变成「可以安全画出来」的树。
 *
 * 符号对照（原 → 本文件）：
 *   gm      → ENGINE_TREE_BUDGET
 *   lq/yKe  → MAX_HREF_CHARS / MAX_KEY_CHARS
 *   IIn     → MAX_SVG_EDGE
 *   lae     → safeHref
 *   bLe     → childText
 *   gLe/MIn/PIn/YTt → spend/measureChars/parseChildren/parseNode
 *   GTt     → parseEngineTree
 *   ZTt     → isEngineTree
 *   hLe     → mergeTrees
 *   j5      → deepEqual
 *   hy      → hasVisibleContent
 *   wRt/bLn → hasEngineNode / EngineOwnSlot（渲染层用）
 */
import { parseSvg, type ParsedSvg } from "./engineSvg";
import { z } from "zod";

/** 原 gm：一份面板/行能画多少东西的上限 */
export const ENGINE_TREE_BUDGET = {
  nodes: 2000,
  paneNodes: 10000,
  depth: 32,
  stringChars: 262144,
  listEntries: 500,
  pictures: 250,
  panelPictures: 500,
} as const;

/** 原 lq：href 字符上限（`pIn` 要求整体可打印 ASCII，见 safeHref） */
export const MAX_HREF_CHARS = 2048;
/** 原 yKe：key/label 等短字符串上限 */
export const MAX_KEY_CHARS = 256;
/** 原 xKe：输入框可以带回的文字上限 */
export const MAX_INPUT_CHARS = 16384;
/** 原 IIn：Svg 显式宽高上限 */
export const MAX_SVG_EDGE = 4096;

/* ── zod schema（原 SW / dae / LIn / TIn / RIn / AIn / DIn / NIn） ── */

const shortKey = z.string().min(1).max(MAX_KEY_CHARS);

/** 原 dae：press 回执指向「哪个插件的哪个 handle」 */
export const pressSchema = z.object({
  plugin: shortKey,
  handle: z.number().int().nonnegative(),
});

/** 原 LIn：所有节点共用的 props 形状（宽松，具体字段按节点类型再校验） */
const propsSchema = z.record(z.string(), z.unknown());

const buttonProps = z.object({
  key: shortKey,
  label: z.string().optional(),
  dimColor: z.boolean().optional(),
});

const inputProps = z.object({
  key: shortKey,
  label: z.string().optional(),
  placeholder: z.string().optional(),
  value: z.string().optional(),
  submitLabel: z.string().optional(),
});

const selectProps = z.object({
  key: shortKey,
  label: z.string().optional(),
  value: z.string().optional(),
  options: z
    .array(z.object({ value: z.string(), label: z.string().optional() }))
    .min(1)
    .max(ENGINE_TREE_BUDGET.listEntries),
});

const markdownProps = z.object({
  text: z.string(),
  key: shortKey.optional(),
  dimColor: z.boolean().optional(),
  pressableLinks: z.array(z.string()).max(ENGINE_TREE_BUDGET.listEntries).optional(),
});

const svgProps = z.object({
  source: z.string(),
  alt: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
});

export type EnginePress = z.infer<typeof pressSchema>;

export interface EngineFragment {
  type: "fragment";
  children: EngineTreeNode[];
}
export interface EngineBox {
  type: "Box";
  props: Record<string, unknown>;
  children: EngineTreeNode[];
}
export interface EngineText {
  type: "Text";
  props: Record<string, unknown>;
  children: EngineTreeNode[];
}
export interface EngineLink {
  type: "Link";
  href: string | undefined;
  label: string | undefined;
  children: string[];
}
export interface EngineCode {
  type: "Code";
  source: string;
}
export interface EngineButton {
  type: "Button";
  key: string;
  label: string | undefined;
  isDim: boolean;
  press: EnginePress;
  children: string[];
}
export interface EngineInput {
  type: "Input";
  key: string;
  label: string | undefined;
  placeholder: string | undefined;
  value: string | undefined;
  submitLabel: string | undefined;
  press: EnginePress;
}
export interface EngineSelect {
  type: "Select";
  key: string;
  label: string | undefined;
  value: string | undefined;
  options: { value: string; label: string }[];
  press: EnginePress;
}
export interface EngineMarkdown {
  type: "Markdown";
  key: string | undefined;
  text: string;
  isDim: boolean;
  press: EnginePress | undefined;
  pressableLinks: string[] | undefined;
}
export interface EngineSvg {
  type: "Svg";
  svg: ParsedSvg | undefined;
  alt: string;
  width: number | undefined;
  height: number | undefined;
}
export interface EngineOwnNode {
  type: "engine";
  ref: number;
}
export interface EngineCut {
  type: "cut";
  limit: string;
  hasLeftOut: boolean;
}

export type EngineTreeNode =
  | string
  | EngineFragment
  | EngineBox
  | EngineText
  | EngineLink
  | EngineCode
  | EngineButton
  | EngineInput
  | EngineSelect
  | EngineMarkdown
  | EngineSvg
  | EngineOwnNode
  | EngineCut;

/* ── 链接白名单 ── */

/** 原 pIn：可打印 ASCII、无空白 */
const PRINTABLE = /^[!-~]+$/;

/** lae @5351908 —— 只放行 https（以及本机 http），且不许带凭据 */
export function safeHref(value: unknown): string | undefined {
  if (
    typeof value !== "string" ||
    value.length > MAX_HREF_CHARS ||
    !PRINTABLE.test(value) ||
    !URL.canParse(value)
  ) {
    return undefined;
  }
  const url = new URL(value);
  const isAllowedProtocol =
    url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost");
  const hasCredentials = url.username !== "" || url.password !== "";
  return isAllowedProtocol && !hasCredentials ? url.href : undefined;
}

/* ── 预算 ── */

interface Budget {
  nodes: number;
  chars: number;
  pictures: number;
  cut: string | undefined;
  hasEngineNode: boolean;
}

/** gLe：扣预算，扣穿了就记录有东西被裁掉 */
function spend(budget: Budget, field: "nodes" | "chars" | "pictures", amount: number): boolean {
  budget[field] -= amount;
  if (budget[field] < 0) budget.cut = field;
  return budget[field] >= 0;
}

/** MIn：props 里所有字符串的总长度（递归，含数组/对象） */
function measureChars(props: unknown): number {
  let total = 0;
  const stack: unknown[] = [props];
  while (stack.length > 0) {
    const value = stack.pop();
    if (typeof value === "string") total += value.length;
    else if (typeof value === "object" && value !== null) {
      for (const inner of Object.values(value)) stack.push(inner);
    }
  }
  return total;
}

/** bLe：把子节点里的文字抽出来（Button/Link 的 label 兜底） */
export function childText(children: EngineTreeNode[]): string[] {
  const text: string[] = [];
  for (const child of children) {
    if (typeof child === "string") text.push(child);
    else if ("children" in child) text.push(...childText(child.children));
  }
  return text;
}

/** KTt：Svg 显式尺寸，只收 (0, MAX_SVG_EDGE] */
function svgEdge(value: unknown): number | undefined {
  return typeof value === "number" && value > 0 && value <= MAX_SVG_EDGE ? value : undefined;
}

/**
 * jTt @5355282 —— 内联 SVG 的净化（去掉脚本/外链/事件属性，只留形状）。
 * 渲染层（lRt）落地前这里先保守返回 undefined：SVG 节点只留 alt 文本。
 */
/** 原 jTt：SVG 净化的唯一入口（见 engineSvg.ts；不合法时 undefined，渲染层只留 alt） */
function safeSvg(source: string): ParsedSvg | undefined {
  return parseSvg(source);
}

function parseChildren(raw: unknown, budget: Budget, depth: number): EngineTreeNode[] {
  if (!Array.isArray(raw)) return [];
  const nodes: EngineTreeNode[] = [];
  for (const child of raw) {
    const parsed = parseNode(child, budget, depth);
    if (parsed !== null) nodes.push(parsed);
    if (budget.cut !== undefined) break;
  }
  return nodes;
}

function parseNode(raw: unknown, budget: Budget, depth: number): EngineTreeNode | null {
  if (typeof raw === "string" || typeof raw === "number") {
    const text = String(raw);
    return spend(budget, "chars", text.length) ? text : null;
  }
  if (typeof raw !== "object" || raw === null || !("type" in raw)) return null;
  const node = raw as Record<string, unknown> & { type: unknown };
  if (depth >= ENGINE_TREE_BUDGET.depth) {
    budget.cut = "depth";
    return null;
  }
  const parsedProps = propsSchema.safeParse(node.props ?? {});
  const props: Record<string, unknown> = parsedProps.success ? parsedProps.data : {};
  if (!spend(budget, "nodes", 1) || !spend(budget, "chars", measureChars(props))) return null;
  const children = parseChildren(node.children, budget, depth + 1);

  switch (node.type) {
    case "Box":
    case "div":
      return { type: "Box", props, children };
    case "Text":
    case "span":
      return { type: "Text", props, children };
    case "b":
      return { type: "Text", props: { ...props, bold: true }, children };
    case "engine": {
      if (budget.hasEngineNode || typeof node.ref !== "number" || !Number.isInteger(node.ref)) {
        return null;
      }
      budget.hasEngineNode = true;
      return { type: "engine", ref: node.ref };
    }
    case "Link":
      return {
        type: "Link",
        href: safeHref(props.href),
        label: typeof props.label === "string" ? props.label : undefined,
        children: childText(children),
      };
    case "Code":
      return typeof props.source === "string" ? { type: "Code", source: props.source } : null;
    case "Button": {
      const shape = buttonProps.safeParse(props);
      const press = pressSchema.safeParse(node.press);
      if (!shape.success || !press.success) return null;
      return {
        type: "Button",
        key: shape.data.key,
        label: shape.data.label,
        isDim: shape.data.dimColor === true,
        press: press.data,
        children: childText(children),
      };
    }
    case "Input": {
      const shape = inputProps.safeParse(props);
      const press = pressSchema.safeParse(node.press);
      if (!shape.success || !press.success) return null;
      return {
        type: "Input",
        key: shape.data.key,
        label: shape.data.label,
        placeholder: shape.data.placeholder,
        value: shape.data.value,
        submitLabel: shape.data.submitLabel,
        press: press.data,
      };
    }
    case "Select": {
      const shape = selectProps.safeParse(props);
      const press = pressSchema.safeParse(node.press);
      if (!shape.success || !press.success) return null;
      const seen = new Set<string>();
      const options: { value: string; label: string }[] = [];
      for (const option of shape.data.options) {
        if (seen.has(option.value)) continue;
        seen.add(option.value);
        options.push({ value: option.value, label: option.label ?? option.value });
      }
      return {
        type: "Select",
        key: shape.data.key,
        label: shape.data.label,
        value: shape.data.value,
        options,
        press: press.data,
      };
    }
    case "Markdown": {
      const shape = markdownProps.safeParse(props);
      if (!shape.success) return null;
      const press = pressSchema.safeParse(node.press);
      return {
        type: "Markdown",
        key: shape.data.key,
        text: shape.data.text,
        isDim: shape.data.dimColor === true,
        press: press.success ? press.data : undefined,
        pressableLinks: shape.data.pressableLinks,
      };
    }
    case "Svg": {
      const shape = svgProps.safeParse(props);
      if (!shape.success) return null;
      return {
        type: "Svg",
        svg: --budget.pictures < 0 ? undefined : safeSvg(shape.data.source),
        alt: shape.data.alt ?? "",
        width: svgEdge(shape.data.width),
        height: svgEdge(shape.data.height),
      };
    }
    case "Client":
      return null;
    default:
      return { type: "fragment", children };
  }
}

/** GTt @5358059 —— 入口：净化 + 预算 + 裁剪提示节点 */
export function parseEngineTree(
  raw: unknown,
  nodeBudget: number = ENGINE_TREE_BUDGET.nodes,
): EngineTreeNode | null {
  const budget: Budget = {
    nodes: nodeBudget,
    chars: ENGINE_TREE_BUDGET.stringChars,
    pictures: ENGINE_TREE_BUDGET.pictures,
    cut: undefined,
    hasEngineNode: false,
  };
  const tree = parseNode(raw, budget, 0);
  const cut = budget.cut ?? (budget.pictures < 0 ? "pictures" : undefined);
  if (cut === undefined) return tree;
  const limit = (
    {
      nodes: `${nodeBudget.toLocaleString("en-US")} elements`,
      chars: `${ENGINE_TREE_BUDGET.stringChars / 1024} KB of text`,
      depth: `${ENGINE_TREE_BUDGET.depth} levels of nesting`,
      pictures: `${ENGINE_TREE_BUDGET.pictures} pictures`,
    } as Record<string, string>
  )[cut];
  const notice: EngineCut = { type: "cut", limit, hasLeftOut: budget.cut !== undefined };
  return tree === null ? notice : { type: "fragment", children: [tree, notice] };
}

/** ZTt：这棵树本身就是单个 engine 引用（行内嵌面板） */
export function isEngineTree(tree: EngineTreeNode | null): tree is EngineOwnNode {
  return tree !== null && typeof tree !== "string" && tree.type === "engine";
}

/** wRt：树里任意位置嵌了 engine 引用 */
export function hasEngineNode(tree: EngineTreeNode | null): boolean {
  if (tree === null || typeof tree === "string") return false;
  if (tree.type === "engine") return true;
  return "children" in tree && tree.children.some((child) => hasEngineNode(child));
}

/** j5：深比较（JSON 语义，够用且与原型一致） */
export function deepEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * hLe @5347042 —— 旧树复用：结构相同就保留旧节点（React 不必重挂 DOM，
 * 插件每秒重绘也不会把已展开/已聚焦的节点打散）。
 */
export function mergeTrees(previous: EngineTreeNode | null, next: EngineTreeNode): EngineTreeNode {
  if (
    previous === null ||
    typeof previous === "string" ||
    typeof next === "string" ||
    previous.type !== next.type
  ) {
    return next;
  }
  if (!("children" in previous) || !("children" in next)) {
    return deepEqual(previous, next) ? previous : next;
  }
  const before = previous.children as EngineTreeNode[];
  const merged = (next.children as EngineTreeNode[]).map((child, index) =>
    mergeTrees(before[index] ?? null, child),
  );
  const same =
    merged.length === before.length &&
    merged.every((child, index) => child === before[index]) &&
    deepEqual({ ...previous, children: null }, { ...next, children: null });
  return same ? previous : ({ ...next, children: merged } as EngineTreeNode);
}

/** hy @5390293 —— 树上有没有「看得见的东西」（空树当没画） */
export function hasVisibleContent(tree: EngineTreeNode): boolean {
  if (typeof tree === "string") return tree.trim() !== "";
  switch (tree.type) {
    case "engine":
      return false;
    case "fragment":
      return tree.children.some(hasVisibleContent);
    case "Box":
    case "Text":
      return (
        typeof tree.props.borderStyle === "string" ||
        tree.props.backgroundColor !== undefined ||
        tree.children.some(hasVisibleContent)
      );
    case "Markdown":
      return tree.text.trim() !== "";
    case "Code":
      return tree.source.trim() !== "";
    default:
      return true;
  }
}

/** pf 的初始空态（原 CLe） */
export interface EngineRenderState {
  tree: EngineTreeNode | null;
  props: unknown;
  drawnBy: string[] | undefined;
  askedKey: string | undefined;
  asked: unknown;
}

export const EMPTY_RENDER_STATE: EngineRenderState = {
  tree: null,
  props: undefined,
  drawnBy: undefined,
  askedKey: undefined,
  asked: undefined,
};
