/**
 * 插件矢量图（Svg 节点）的净化与重绘 —— 原 `jTt`/`qTt`/`kIn`/`WTt`/`UTt`/`VTt`/`EIn`/`bpe`。
 *
 * 插件给的是一段 `<svg …>…</svg>` 源码。原版不把它塞进 DOM（那样等于把脚本执行权
 * 交给插件），而是：
 *   1. 只认第一个 `<svg …>` 开标签，用正则逐属性解析（`HTt`）——属性名/值完全可控；
 *   2. 依 viewBox 与 width/height 决定「谁说了算」：有正 viewBox 就保留 width/height
 *      并剥掉 viewBox/preserveAspectRatio（后面自己补），否则反过来剥宽高；
 *   3. 渲染时按实际盒子尺寸重新拼一条 `data:image/svg+xml` URL（`qTt`），
 *      并把主题色/字体以属性形式注入（`takes.color/font` 记录插件是否自带）；
 *   4. 含动画（`<animate>`/`<set>`/`animation:` 样式）的图标记为 moves，渲染层据此决定
 *      是否允许它动。
 * 全程不做 HTML 解析、不执行任何插件 JS。
 */

/** 原 _In：补进 head 的命名空间 */
const SVG_NS = "http://www.w3.org/2000/svg";
/** 原 yIn：单张图源码上限 */
export const MAX_SVG_SOURCE = 131072;

/** 原 fLe：跳过前导空白 / XML 声明 / 注释 / doctype */
const LEADING = /(?:\s+|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!doctype[^[>]*(?:\[[^\]]*\][^>]*)?>)*/iy;
/** 原 cae：`<svg …>` 开标签（属性值可带引号，引号内允许 `>`） */
const OPEN_TAG = /<svg(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>/y;
/** 原 HTt：属性名 = "值" | '值' */
const ATTR = /\s([^\s=/>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
/** 原 $Tt：viewBox / 长度文本的字面白名单 */
const PLAIN_TEXT = /^[\w\s.,%+-]{1,64}$/;
/** 原 xIn：动画检测 */
const MOVES = /<animate|<set[\s/>]|animation(?:-[a-z-]{1,24})?\s*:(?!\s*none\b)/i;

const NUMBER_SOURCE = String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d\d?)?`;
/** 原 wIn：长度（数字 + 可选单位） */
const LENGTH = new RegExp(String.raw`^\s*(${NUMBER_SOURCE})(px|pt|pc|in|cm|mm|q|r?em|%)?\s*$`, "i");
/** 原 CIn：viewBox 四个数（逗号或空白分隔） */
const VIEWBOX = new RegExp(
  String.raw`^\s*(${NUMBER_SOURCE})${String.raw`(?:\s*,\s*|\s+|(?=[+.-]))(${NUMBER_SOURCE})`.repeat(3)}\s*$`,
  "i",
);
/** 原 SIn：单位 → px 换算（% 单独处理） */
const UNIT_SCALE: Record<string, number> = {
  px: 1,
  em: 16,
  rem: 16,
  pt: 1.3333333333333333,
  pc: 16,
  in: 96,
  cm: 37.79527559055118,
  mm: 3.7795275590551185,
  q: 0.9448818897637796,
};

/** 长度：绝对像素或父容器占比 */
export type SvgLength = { pixels: number } | { share: number };

export interface SvgNatural {
  width: number;
  height: number;
  ratio: number | undefined;
  /** 宽高皆未给（由内容自撑） */
  fills: boolean;
}

/** 原 jTt 的产出 */
export interface ParsedSvg {
  source: string;
  /** 开标签（已剥掉渲染层要自己补的属性，并保证带 xmlns） */
  head: string;
  /** 闭标签之后的内容（`</svg>` 起） */
  rest: string;
  /** 宽高由 viewBox 比例决定时是 undefined */
  sides: { width: SvgLength; height: SvgLength } | undefined;
  takes: { color: boolean; font: boolean };
  natural: SvgNatural;
  /** 含动画 */
  moves: boolean;
}

/** 原 `String.prototype.toWellFormed`（lib 目标是 es2022，自己实现一份） */
function toWellFormed(value: string): string {
  return value.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    "\uFFFD",
  );
}

/** 原 gpe：文本转义 */
function escapeText(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** 原 bpe：属性值转义 */
function escapeAttribute(value: string): string {
  return escapeText(value).replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

/** 原 WTt：长度解析；解析不出按 100%（=满格） */
export function measureLength(text = ""): SvgLength {
  const match = (PLAIN_TEXT.test(text) ? LENGTH.exec(text) : null) ?? [];
  const amount = Number(match[1]);
  const unit = (match[2] ?? "px") as string;
  if (unit === "%") return { share: amount / 100 };
  const pixels = amount * (UNIT_SCALE[unit.toLowerCase()] ?? Number.NaN);
  return Number.isNaN(pixels) ? { share: 1 } : { pixels: Math.max(0, pixels) };
}

/** 原 UTt：明确写成了 0 */
export function isZeroLength(length: SvgLength): boolean {
  return "pixels" in length && length.pixels === 0;
}

/** 原 VTt：把占比换算成绝对像素 */
export function toPixels(length: SvgLength, basis: number): number {
  return "pixels" in length ? length.pixels : length.share * basis;
}

/** 原 kIn：推导 natural 尺寸 */
export function naturalSize(
  width: number | undefined,
  height: number | undefined,
  ratio: number | "none" | undefined,
): SvgNatural {
  if (width !== undefined && height !== undefined) {
    const computed = width * height > 0 ? width / height : undefined;
    return { width, height, ratio: computed ?? (ratio === "none" ? undefined : ratio), fills: false };
  }
  if (typeof ratio !== "number") {
    const neither = ratio === undefined;
    return {
      width: (neither ? width : undefined) ?? 300,
      height: (neither ? height : undefined) ?? 150,
      ratio: undefined,
      fills: false,
    };
  }
  return {
    width: width ?? (height ?? 0) * ratio,
    height: height ?? (width ?? 0) / ratio,
    ratio,
    fills: width === undefined && height === undefined,
  };
}

/** 原 EIn：拼成 data URI（`toWellFormed` 把孤立代理项换 U+FFFD，encodeURIComponent 才不抛） */
export function svgDataUrl(source: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(toWellFormed(source))}`;
}

/** 原 jTt @5355282 —— 净化入口：不合法就 undefined（渲染层只留 alt 文本） */
export function parseSvg(source: unknown): ParsedSvg | undefined {
  if (typeof source !== "string" || source.length > MAX_SVG_SOURCE) return undefined;
  LEADING.lastIndex = 0;
  LEADING.test(source);
  OPEN_TAG.lastIndex = LEADING.lastIndex;
  const openTag = OPEN_TAG.exec(source)?.[0];
  if (openTag === undefined) return undefined;
  const attributes = new Map(
    Array.from(openTag.matchAll(ATTR), (match) => [match[1], match[2] ?? match[3] ?? ""]),
  );
  /** 闭标签起点 */
  const closeAt = OPEN_TAG.lastIndex - (openTag.endsWith("/>") ? 2 : 1);
  const openAt = OPEN_TAG.lastIndex - openTag.length;
  const box = attributes.get("viewBox") ?? "";
  const viewBox = PLAIN_TEXT.test(box) ? VIEWBOX.exec(box) : null;
  const boxWidth = Number(viewBox?.[3]);
  const boxHeight = Number(viewBox?.[4]);
  const hasBox = boxWidth > 0 && boxHeight > 0;
  const isStretched = /^\s*none(?:\s+(?:meet|slice))?\s*$/.test(
    attributes.get("preserveAspectRatio") ?? "",
  );
  const width = measureLength(attributes.get("width"));
  const height = measureLength(attributes.get("height"));
  // 宽高一律剥掉（绘制时由 paintSvg 写回盒子像素值）；有正 viewBox 的图保留 viewBox
  // 让浏览器自己缩放，没有的就连 viewBox/preserveAspectRatio 一起剥掉，改由 sides 反推
  const stripped = hasBox ? ["width", "height"] : ["width", "height", "viewBox", "preserveAspectRatio"];
  return {
    source,
    head:
      source.slice(0, openAt) +
      source.slice(openAt, closeAt).replace(ATTR, (whole, name: string) =>
        stripped.includes(name) ? "" : whole,
      ) +
      (attributes.has("xmlns") ? "" : ` xmlns="${SVG_NS}"`),
    sides:
      hasBox || isZeroLength(width) || isZeroLength(height) ? undefined : { width, height },
    rest: source.slice(closeAt),
    takes: { color: !attributes.has("color"), font: !attributes.has("font-family") },
    natural: naturalSize(
      "pixels" in width ? width.pixels : undefined,
      "pixels" in height ? height.pixels : undefined,
      hasBox ? (isStretched ? "none" : boxWidth / boxHeight) : undefined,
    ),
    moves: MOVES.test(source),
  };
}

/** 原 qTt —— 按实际盒子与主题重绘成 data URI */
export function paintSvg(
  parsed: ParsedSvg,
  box: { width: number; height: number; color: string; font: string },
): string {
  const scaledWidth = parsed.sides && toPixels(parsed.sides.width, box.width);
  const scaledHeight = parsed.sides && toPixels(parsed.sides.height, box.height);
  const fits = scaledWidth !== undefined && scaledHeight !== undefined && scaledWidth * scaledHeight > 0;
  return svgDataUrl(
    `${parsed.head} width="${box.width}" height="${box.height}"` +
      (fits ? ` viewBox="0 0 ${scaledWidth} ${scaledHeight}" preserveAspectRatio="none"` : "") +
      (parsed.takes.color ? ` color="${escapeAttribute(box.color)}"` : "") +
      (parsed.takes.font ? ` font-family="${escapeAttribute(box.font)}"` : "") +
      parsed.rest,
  );
}
