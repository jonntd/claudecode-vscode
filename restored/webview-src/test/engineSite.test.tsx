/**
 * engineSite.test —— 引擎树渲染层（EngineTreeView）+ 站点 hook 的静态行为。
 *
 * SSR 下 effect 不跑，因此这里验证的是「渲染出来的 DOM 形状」：
 *   1. 各类节点落到约定的类名/属性（样式表靠这些类名生效）；
 *   2. `engine` 引用处渲染 own 槽、剪裁提示走 cut 样式、空 href 不产链接；
 *   3. `useEngineSite` 的初态是空树、owner 回落到站点名（原 pf/SLe 语义）。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EngineTreeView } from "../components/EngineTreeView";
import { siteOwner, useEngineSite } from "../components/engineSite";
import type { EngineTreeNode } from "../engineTree";

const handlers = {
  onPress: () => {},
  onInput: () => Promise.resolve(true),
  inputsAnswered: () => ({ now: 0, whenAsked: 0 }),
  onSelect: () => {},
  onOpenUrl: () => {},
  owner: "UserMessage",
};

function draw(tree: EngineTreeNode, own: unknown = null): string {
  return renderToStaticMarkup(
    createElement(EngineTreeView, {
      tree,
      own: own as never,
      onPress: handlers.onPress,
      onInput: handlers.onInput,
      inputsAnswered: handlers.inputsAnswered,
      onSelect: handlers.onSelect,
      onOpenUrl: handlers.onOpenUrl,
      owner: handlers.owner,
    }),
  );
}

test("EngineTreeView：Box/Text/Button 落到约定的 CSS 类名与 press 标记", () => {
  const html = draw({
    type: "Box",
    props: { flexDirection: "column" },
    children: [
      {
        type: "Text",
        props: { bold: true },
        children: ["hello"],
      },
      {
        type: "Button",
        key: "b1",
        label: "Run",
        isDim: false,
        press: { plugin: "demo", handle: 7 },
        children: [],
      },
    ],
  });
  assert.match(html, /class="root_HKVJBw"/);
  assert.match(html, /class="box_HKVJBw"/);
  assert.match(html, /class="text_HKVJBw"/);
  // 原 fRt：bold===true → fontWeight:700（不是关键词 bold）
  assert.match(html, /font-weight:700/);
  assert.match(html, /hello/);
  assert.match(html, /class="button_HKVJBw"/);
  assert.match(html, /data-press-key="b1"/);
  assert.match(html, />Run</);
});

test("EngineTreeView：engine 引用渲染 own 槽，cut 节点显示剪裁文案", () => {
  const ownHtml = draw({ type: "engine", ref: 0 }, createElement("b", null, "own-here"));
  assert.match(ownHtml, /class="own_HKVJBw"/);
  assert.match(ownHtml, /data-engine-own=""/);
  assert.match(ownHtml, />own-here</);

  const cutHtml = draw({ type: "cut", limit: "2000 elements", hasLeftOut: true });
  assert.match(cutHtml, /class="cut_HKVJBw"/);
  assert.match(cutHtml, /Drawing cut at this panel&#x27;s limit of 2000 elements/);
});

test("EngineTreeView：Link 有 href 才是链接，Markdown 短文本不进取渲染器", () => {
  const html = draw({
    type: "Box",
    props: {},
    children: [
      { type: "Link", href: "https://example.com/a", label: "docs", children: [] },
      { type: "Link", href: undefined, label: "plain", children: [] },
      // 原 bIn：短纯文本**仍然算** markdown（走富渲染器）；超预算才降级成 plain
      {
        type: "Markdown",
        key: undefined,
        text: `plain fallback ${"x".repeat(16385)}`,
        isDim: false,
        press: undefined,
        pressableLinks: undefined,
      },
      { type: "Code", source: "echo hi" },
    ],
  });
  assert.match(html, /<a class="link_HKVJBw" href="https:\/\/example.com\/a"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /plain/);
  assert.doesNotMatch(html, /href="undefined"/);
  assert.match(html, /data-engine-markdown="plain"/);
  assert.match(html, /<pre class="code_HKVJBw"><code>echo hi<\/code><\/pre>/);
});

test("siteOwner：有绘制者用绘制者，否则回落到站点名（原 SLe）", () => {
  assert.equal(siteOwner(["alpha", "beta"], "UserMessage"), "alpha+beta");
  assert.equal(siteOwner([], "UserMessage"), "UserMessage");
  assert.equal(siteOwner(undefined, "ToolResult"), "ToolResult");
});

test("useEngineSite：无可用引擎时初态为空树，owner 回落到站点名", () => {
  const store = {
    available: { value: false },
    epochFor: () => "0:0",
    render: () => Promise.resolve(undefined),
    isUnhooked: () => false,
    noteShown: () => {},
    press: () => {},
    input: () => Promise.resolve(true),
    select: () => {},
  };
  /** 组件里直接调 hook，SSR 渲染一次看返回值 */
  function Probe(): null {
    const site = useEngineSite({
      store,
      component: "UserMessage",
      instanceId: "row-1",
      props: { text: "hi" },
      viewport: { columns: 60, rows: 20 },
      onOpenUrl: () => {},
    });
    assert.equal(site.tree, null);
    assert.equal(site.handlers.owner, "UserMessage");
    assert.equal(site.answered, undefined);
    (globalThis as unknown as Record<string, unknown>).__siteProbe = site;
    return null;
  }
  const html = renderToStaticMarkup(createElement(Probe));
  assert.equal(html, "");
  const site = (globalThis as unknown as Record<string, unknown>).__siteProbe as { tree: unknown };
  assert.equal(site.tree, null);
});
