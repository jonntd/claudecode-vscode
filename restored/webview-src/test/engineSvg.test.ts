/**
 * `engineSvg.ts` 单测 —— 对齐原 `jTt`/`qTt`/`kIn`/`WTt`/`VTt`/`EIn` 的判定。
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  MAX_SVG_SOURCE,
  isZeroLength,
  measureLength,
  naturalSize,
  paintSvg,
  parseSvg,
  svgDataUrl,
  toPixels,
} from "../engineSvg";

test("parseSvg 拒绝非字符串与超长源码", () => {
  assert.equal(parseSvg(42), undefined);
  assert.equal(parseSvg(undefined), undefined);
  assert.equal(parseSvg(`<svg>${"x".repeat(MAX_SVG_SOURCE)}</svg>`), undefined);
  assert.equal(parseSvg("not an svg at all"), undefined);
});

test("parseSvg 补 xmlns、剥 width/height（有正 viewBox 时）", () => {
  const parsed = parseSvg('<svg width="40" height="20" viewBox="0 0 8 4"><rect/></svg>');
  assert.ok(parsed);
  assert.match(parsed.head, /^<svg/);
  assert.ok(parsed.head.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(!parsed.head.includes("width="));
  assert.ok(!parsed.head.includes("height="));
  // 有正 viewBox 时 sides 交给渲染层按盒子算（viewBox 本身留在 head 里缩放）
  assert.equal(parsed.sides, undefined);
  assert.ok(parsed.head.includes('viewBox="0 0 8 4"'));
  assert.deepEqual(parsed.natural, { width: 40, height: 20, ratio: 2, fills: false });
  // rest 从「开标签末尾那个 `>` / `/>`」开始，绘制时插在 head 与 rest 之间
  assert.equal(parsed.rest, "><rect/></svg>");
});

test("parseSvg 无有效 viewBox 时把宽高换算成 sides，并剥掉 viewBox/preserveAspectRatio", () => {
  const parsed = parseSvg('<svg viewBox="0" width="10" preserveAspectRatio="none" height="5"/>');
  assert.ok(parsed);
  // 宽高一律从 head 剥掉：绘制时由 paintSvg 按盒子像素重写
  assert.ok(!parsed.head.includes('width="10"'));
  assert.ok(!parsed.head.includes('height="5"'));
  assert.ok(!parsed.head.includes("viewBox="));
  assert.ok(!parsed.head.includes("preserveAspectRatio="));
  assert.deepEqual(parsed.sides, { width: { pixels: 10 }, height: { pixels: 5 } });
  // 自闭合开标签的 rest 就是 `/>`
  assert.equal(parsed.rest, "/>");
});

test("parseSvg 记录插件自带的 color / font-family", () => {
  const bare = parseSvg('<svg width="1" height="1"></svg>');
  assert.deepEqual(bare?.takes, { color: true, font: true });
  const painted = parseSvg('<svg width="1" height="1" color="#123" font-family="Mono"></svg>');
  assert.deepEqual(painted?.takes, { color: false, font: false });
});

test("parseSvg 检出动画", () => {
  assert.equal(parseSvg('<svg width="1" height="1"><animate/></svg>')?.moves, true);
  assert.equal(parseSvg('<svg width="1" height="1"><set/></svg>')?.moves, true);
  assert.equal(
    parseSvg('<svg width="1" height="1"><style>rect{animation:spin 1s}</style></svg>')?.moves,
    true,
  );
  assert.equal(
    parseSvg('<svg width="1" height="1"><style>rect{animation:none}</style></svg>')?.moves,
    false,
  );
});

test("measureLength 单位换算与百分比", () => {
  assert.deepEqual(measureLength("12"), { pixels: 12 });
  assert.deepEqual(measureLength("2em"), { pixels: 32 });
  assert.deepEqual(measureLength("1in"), { pixels: 96 });
  assert.deepEqual(measureLength("50%"), { share: 0.5 });
  // 解析不出 → 满格
  assert.deepEqual(measureLength("wat!!"), { share: 1 });
  assert.equal(isZeroLength(measureLength("0")), true);
  assert.equal(isZeroLength(measureLength("0%")), false);
  assert.equal(toPixels({ share: 0.5 }, 200), 100);
  assert.equal(toPixels({ pixels: 7 }, 200), 7);
});

test("naturalSize 对齐原 kIn 的三个分支", () => {
  assert.deepEqual(naturalSize(40, 20, 3), { width: 40, height: 20, ratio: 2, fills: false });
  // 只有比例：按 300×150 缺省补齐
  assert.deepEqual(naturalSize(undefined, undefined, undefined), {
    width: 300,
    height: 150,
    ratio: undefined,
    fills: false,
  });
  // 有比例无宽高 → fills（原版由 `(undefined ?? 0) * ratio` 得 0×0，尺寸交给 CSS 撑满）
  assert.deepEqual(naturalSize(undefined, undefined, 2), {
    width: 0,
    height: 0,
    ratio: 2,
    fills: true,
  });
  // 宽高都给出时比例由尺寸算；"none"（拉伸）只在算不出比例时生效
  assert.deepEqual(naturalSize(10, 10, "none"), {
    width: 10,
    height: 10,
    ratio: 1,
    fills: false,
  });
  assert.deepEqual(naturalSize(0, 10, "none"), {
    width: 0,
    height: 10,
    ratio: undefined,
    fills: false,
  });
});

test("paintSvg 按盒子重绘并注入主题色/字体", () => {
  const parsed = parseSvg('<svg width="40" height="20" viewBox="0 0 8 4"><rect/></svg>');
  assert.ok(parsed);
  const url = paintSvg(parsed, { width: 100, height: 50, color: "#eee", font: "Mono" });
  assert.ok(url.startsWith("data:image/svg+xml;charset=utf-8,"));
  const decoded = decodeURIComponent(url.slice("data:image/svg+xml;charset=utf-8,".length));
  assert.ok(decoded.includes('width="100"'));
  assert.ok(decoded.includes('height="50"'));
  // 有正 viewBox 的图保留插件原 viewBox，只换像素宽高（浏览器自己缩放）
  assert.ok(decoded.includes('viewBox="0 0 8 4"'));
  assert.equal(decoded.includes('preserveAspectRatio="none"'), false);
  assert.ok(decoded.includes('color="#eee"'));
  assert.ok(decoded.includes('font-family="Mono"'));
});

test("paintSvg 不覆盖插件自带的 color/font-family", () => {
  const parsed = parseSvg('<svg width="10" height="10" color="red"></svg>');
  assert.ok(parsed);
  const decoded = decodeURIComponent(
    paintSvg(parsed, { width: 10, height: 10, color: "#eee", font: "Mono" }).slice(
      "data:image/svg+xml;charset=utf-8,".length,
    ),
  );
  assert.equal(decoded.includes("#eee"), false);
  assert.ok(decoded.includes('font-family="Mono"'));
});

test("svgDataUrl 用替换字符吸收孤立代理项", () => {
  const url = svgDataUrl("<svg>\uD800</svg>");
  assert.ok(url.includes("%EF%BF%BD"));
});
