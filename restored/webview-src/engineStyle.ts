/**
 * 引擎面板节点的 props → CSS 映射（原 webview/index.js @5374270-5378140）
 *
 * 插件树的 props 用的是 TUI/Ink 风格的名字（flexDirection / rowGap / marginX /
 * borderStyle / dimColor…），单位是字符宽与行高（ch / lh）。这一层把名字和单位
 * 翻译成真正能在 DOM 上生效的 style，同时保证：不认识的取值一律丢弃（绝不透传），
 * 颜色只能是设计 token、ANSI 名、hex 或 rgb()。
 *
 * 符号对照（原 → 本文件）：
 *   dRt  → CARDINAL_COLORS      sLn → ANSI_COLORS
 *   aLn/lLn → HEX_COLOR / RGB_COLOR
 *   yA   → MARKDOWN_BUDGET      cLn → PERCENT
 *   EW   → colorToken           Bb → sizeToken        pae → pick
 *   uRt  → numberOf             q5 → edges            fLn → borderOf
 *   pRt  → boxStyle             fRt → textStyle       mLn → textDecoration
 *   dLn/uLn/hLn/pLn → FLEX_DIRECTIONS / FLEX_WRAPS / ALIGN_ITEMS / JUSTIFY_CONTENT
 */

/** 原 dRt：语义色 token */
export const CARDINAL_COLORS: Record<string, string> = {
  text: "var(--app-primary-foreground)",
  inverseText: "var(--app-primary-background)",
  inactive: "var(--app-secondary-foreground)",
  subtle: "var(--app-disabled-foreground)",
  secondaryText: "var(--app-secondary-foreground)",
  background: "var(--app-primary-background)",
  promptBorder: "var(--app-input-border)",
  error: "var(--app-error-foreground)",
  success: "var(--app-success-foreground)",
  warning: "var(--app-warning-foreground)",
  claude: "var(--app-claude-orange)",
  permission: "var(--app-accent-color)",
  suggestion: "var(--app-accent-color)",
  ide: "var(--app-accent-color)",
  diffAdded: "var(--app-diff-addition-foreground)",
  diffRemoved: "var(--app-diff-deletion-foreground)",
  userMessageBackground: "var(--app-secondary-background)",
  bashMessageBackgroundColor: "var(--app-code-background)",
};

/** 原 sLn：ANSI 基本色名（会映射到 --app-ansi-*） */
export const ANSI_COLORS = new Set([
  "black",
  "red",
  "green",
  "yellow",
  "blue",
  "magenta",
  "cyan",
  "white",
  "gray",
  "grey",
]);

const HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;
const RGB_COLOR = /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/;
const PERCENT = /^\d+(\.\d+)?%$/;

/** 原 yA：Markdown 节点走富文本渲染的预算 */
export const MARKDOWN_BUDGET = {
  chars: 16384,
  emphasisMarks: 1024,
  linkBrackets: 128,
  run: 32,
  indent: 32,
  quoteDepth: 16,
} as const;

export const FLEX_DIRECTIONS = ["row", "column", "row-reverse", "column-reverse"] as const;
export const FLEX_WRAPS = ["wrap", "nowrap", "wrap-reverse"] as const;
export const ALIGN_ITEMS = ["flex-start", "center", "flex-end", "stretch"] as const;
export const JUSTIFY_CONTENT = [
  "flex-start",
  "center",
  "flex-end",
  "space-between",
  "space-around",
  "space-evenly",
] as const;

/** EW @5375445 —— 颜色名 → CSS 颜色；不认识的一律 undefined */
export function colorToken(value: unknown): string | undefined {
  if (typeof value !== "string" || value === "") return undefined;
  const cardinal = Object.hasOwn(CARDINAL_COLORS, value) ? CARDINAL_COLORS[value] : undefined;
  const bare = value.replace(/^ansi:/, "");
  const ansiName = bare === "blackBright" ? "gray" : bare.replace(/Bright$/, "");
  const ansi = ANSI_COLORS.has(ansiName) ? `var(--app-ansi-${ansiName.replace("grey", "gray")})` : undefined;
  const literal = HEX_COLOR.test(value) || RGB_COLOR.test(value) ? value : undefined;
  return cardinal ?? ansi ?? literal;
}

/** uRt —— 纯数字 prop（flexGrow/flexShrink） */
function numberOf(props: Record<string, unknown>, name: string): number | undefined {
  const value = props[name];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** Bb @5376274 —— 尺寸：数字按格数/行数换算成 ch/lh，字符串只收百分比 */
function sizeToken(
  props: Record<string, unknown>,
  name: string,
  unit: "ch" | "lh",
): string | undefined {
  const value = props[name];
  const numeric =
    typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 10000
      ? `${value}${unit}`
      : undefined;
  const percent = typeof value === "string" && PERCENT.test(value);
  return numeric ?? (percent ? value : undefined);
}

/** pae —— 枚举 prop */
function pick<T extends readonly string[]>(
  props: Record<string, unknown>,
  name: string,
  allowed: T,
): T[number] | undefined {
  const value = props[name];
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T[number])
    : undefined;
}

/** q5 —— 单值回落：marginTop → marginY → margin */
function edges(
  props: Record<string, unknown>,
  names: [string, string, string],
  unit: "ch" | "lh",
): string | undefined {
  return (
    sizeToken(props, names[0], unit) ??
    sizeToken(props, names[1], unit) ??
    sizeToken(props, names[2], unit)
  );
}

/** fLn —— 边框只认 borderStyle 存在与否，颜色走 token */
function borderOf(props: Record<string, unknown>): string | undefined {
  const hasStyle = typeof props.borderStyle === "string";
  const color = colorToken(props.borderColor) ?? "var(--app-widget-border)";
  return hasStyle ? `1px solid ${color}` : undefined;
}

/** pRt @5376710 —— Box 节点 → style */
export function boxStyle(props: Record<string, unknown>): Record<string, string | number | undefined> {
  const flexDirection = pick(props, "flexDirection", FLEX_DIRECTIONS) ?? "row";
  const flexWrap =
    pick(props, "flexWrap", FLEX_WRAPS) ?? (flexDirection.startsWith("row") ? "wrap" : undefined);
  return {
    display: props.display === "none" ? "none" : "flex",
    flexDirection,
    flexGrow: numberOf(props, "flexGrow"),
    flexShrink: numberOf(props, "flexShrink"),
    flexWrap,
    alignItems: pick(props, "alignItems", ALIGN_ITEMS),
    justifyContent: pick(props, "justifyContent", JUSTIFY_CONTENT),
    rowGap: sizeToken(props, "rowGap", "lh") ?? sizeToken(props, "gap", "lh"),
    columnGap: sizeToken(props, "columnGap", "ch") ?? sizeToken(props, "gap", "ch"),
    width: sizeToken(props, "width", "ch"),
    height: sizeToken(props, "height", "lh"),
    minWidth: sizeToken(props, "minWidth", "ch"),
    minHeight: sizeToken(props, "minHeight", "lh"),
    marginTop: edges(props, ["marginTop", "marginY", "margin"], "lh"),
    marginBottom: edges(props, ["marginBottom", "marginY", "margin"], "lh"),
    marginLeft: edges(props, ["marginLeft", "marginX", "margin"], "ch"),
    marginRight: edges(props, ["marginRight", "marginX", "margin"], "ch"),
    paddingTop: edges(props, ["paddingTop", "paddingY", "padding"], "lh"),
    paddingBottom: edges(props, ["paddingBottom", "paddingY", "padding"], "lh"),
    paddingLeft: edges(props, ["paddingLeft", "paddingX", "padding"], "ch"),
    paddingRight: edges(props, ["paddingRight", "paddingX", "padding"], "ch"),
    border: borderOf(props),
    borderRadius: props.borderStyle === "round" ? "6px" : undefined,
    backgroundColor: colorToken(props.backgroundColor),
    overflow: props.overflow === "hidden" ? "hidden" : undefined,
  };
}

/** mLn —— 下划线/删除线 */
export function textDecoration(props: Record<string, unknown>): string | undefined {
  const marks = [
    props.underline === true ? "underline" : "",
    props.strikethrough === true ? "line-through" : "",
  ].filter(Boolean);
  return marks.length > 0 ? marks.join(" ") : undefined;
}

/** fRt @5378020 —— Text 节点 → style（inverse 交换前景/背景） */
export function textStyle(props: Record<string, unknown>): Record<string, string | number | undefined> {
  const color = colorToken(props.color);
  const background = colorToken(props.backgroundColor);
  const inverse = props.inverse === true;
  const wraps = props.wrap === undefined || props.wrap === "wrap";
  const truncates = typeof props.wrap === "string" && props.wrap.startsWith("truncate");
  return {
    color: inverse ? (background ?? "var(--app-primary-background)") : color,
    backgroundColor: inverse ? (color ?? "var(--app-primary-foreground)") : background,
    opacity: props.dimColor === true ? 0.65 : undefined,
    fontWeight: props.bold === true ? 700 : undefined,
    fontStyle: props.italic === true ? "italic" : undefined,
    textDecoration: textDecoration(props),
    whiteSpace: wraps ? "pre-wrap" : "pre",
    overflow: wraps ? undefined : "hidden",
    textOverflow: truncates ? "ellipsis" : undefined,
  };
}

/** gIn —— decodeURI 安全版（pressableLinks 比对用） */
export function decodeHrefSafe(href: string): string {
  try {
    return decodeURI(href);
  } catch {
    return href;
  }
}

/** mIn：Markdown 里允许出现的协议 */
export const MARKDOWN_PROTOCOLS = new Set(["https:", "http:", "file:"]);

export type MarkdownLinkDecision = { kind: "press"; href: string } | { kind: "open"; href: string };

/** vIn @5353170 —— Markdown 链接：可点的走 press，其余只放行白名单**
 * （pressableLinks 命中 → press；否则退回 safeHref 的 open；都不行就不渲染链接） */
export function markdownLink(
  href: string | undefined,
  pressableLinks: string[] | undefined,
  isSafeHref: (value: unknown) => string | undefined,
  maxHrefChars: number,
): MarkdownLinkDecision | undefined {
  if (
    href === undefined ||
    href.length > maxHrefChars ||
    !URL.canParse(href) ||
    !MARKDOWN_PROTOCOLS.has(new URL(href).protocol)
  ) {
    return undefined;
  }
  if (pressableLinks !== undefined) {
    const decoded = decodeHrefSafe(href);
    const hit = pressableLinks.find((entry) => entry === href || entry === decoded);
    if (hit !== undefined) return { kind: "press", href: hit };
  }
  const safe = isSafeHref(href);
  return safe === undefined ? undefined : { kind: "open", href: safe };
}

/** bIn @5353110 —— 这串文字值不值得走富文本 Markdown（否则按纯文本画） */
export function looksLikeMarkdown(text: string): boolean {
  if (text.length > MARKDOWN_BUDGET.chars) return false;
  let emphasis = 0;
  let brackets = 0;
  let run = 0;
  let previous = "";
  for (const char of text) {
    emphasis += "*_~".includes(char) ? 1 : 0;
    brackets += char === "[" ? 1 : 0;
    run = char === previous && "*_~[>".includes(char) ? run + 1 : 1;
    previous = char;
    if (run > MARKDOWN_BUDGET.run || emphasis > MARKDOWN_BUDGET.emphasisMarks || brackets > MARKDOWN_BUDGET.linkBrackets) {
      return false;
    }
  }
  return text.split("\n").every((line) => {
    const indent = /^[ \t]*/.exec(line)?.[0].length ?? 0;
    const quotes = (/^[\s>]*/.exec(line)?.[0].match(/>/g) ?? []).length;
    return indent <= MARKDOWN_BUDGET.indent && quotes <= MARKDOWN_BUDGET.quoteDepth;
  });
}
