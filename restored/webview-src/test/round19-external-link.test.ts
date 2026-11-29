import "./setup";
/**
 * round19-external-link.test.ts —— Ch/ExternalLink 惰性渲染语义钉死
 * （REMAINING-GAPS-20261115.md 第③项，round 19）。
 *
 * 原版锚点（restored/webview/index.pretty.js，310,867 行权威①）：
 *   - Nm @190244-190253：外链 URL 校验——!e → undefined；new URL(e) 抛错 →
 *     undefined；protocol 为 "http:"/"https:" → 返回入参 e **原样**（非
 *     URL().href 序列化产物），否则 undefined。
 *   - Ch @266012-266023：let o = Nm(e)；!o → m("span", { className: n,
 *     children: i })——惰性 span，无 href 无 onClick；o 在场 → m("a",
 *     { href: o, className: n, onClick: (r) => { (Mb(r), t(o)) } })，
 *     其中 Mb @266001 = (preventDefault, stopPropagation)。
 *   - 无 https:// 前缀拼接行为：原版对无 scheme 输入一律校验失败 → span。
 *
 * 还原版缺陷（修复前 ChatAreaParts.tsx ExternalLink）：
 *   - 恒渲染 <a>，无惰性 span 分支；
 *   - /^https?:\/\// 不中即拼 "https://" 前缀（原版无此行为，
 *     javascript: 等危险协议被拼成 "https://javascript:…" 的 a）；
 *   - onClick 仅 preventDefault，缺 Mb 后半 stopPropagation。
 *
 * 运行方式（同 scripts/run-tests.mjs 门 3 参数，outfile 落 restored/ 根使
 * jsdom 从仓库根 node_modules 解析）：
 *   npx esbuild webview-src/test/round19-external-link.test.ts --bundle
 *     --platform=node --format=cjs --jsx=automatic --external:jsdom
 *     --outfile=round19-external-link.test.bundle.cjs
 *   node --test round19-external-link.test.bundle.cjs
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { createElement, act } from "react";
import type { ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { ExternalLink } from "../components/ChatAreaParts";

const CLS = "learnMore_X9k";

const markup = (href: string): string =>
  renderToStaticMarkup(
    createElement(ExternalLink, { href, openURL: () => {}, className: CLS, children: "Docs" }),
  );

/** createRoot+act 真挂载（事件委托需要容器祖先链；同 recovered-SessionStatusChip.test 模式） */
function mount(node: ReactElement): {
  root: ReturnType<typeof createRoot>;
  container: HTMLDivElement;
} {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(node);
  });
  return { root, container };
}

function teardown(m: ReturnType<typeof mount>): void {
  act(() => {
    m.root.unmount();
  });
  m.container.remove();
}

describe("Ch/ExternalLink 惰性渲染（原 Ch@266012-266023 + Nm@190244-190253）", () => {
  test("无 scheme → 惰性 span（无 href 属性；原版无 https:// 拼接）", () => {
    const m = markup("code.claude.com/docs/en/permission-modes");
    assert.ok(m.startsWith("<span"), `应渲染惰性 span，实得 ${m}`);
    assert.ok(!m.includes("href="), "span 分支无 href 属性");
    assert.ok(m.includes(`class="${CLS}"`), "className 透传");
    assert.ok(m.includes(">Docs</span>"), "children 透传");
  });

  test("ftp:// 协议 → 惰性 span（Nm protocol 白名单仅 http:/https:）", () => {
    const m = markup("ftp://example.com/file");
    assert.ok(m.startsWith("<span"), `应渲染惰性 span，实得 ${m}`);
    assert.ok(!m.includes("href="), "span 分支无 href 属性");
  });

  test("javascript: 协议 → 惰性 span（不产出含危险协议的 a；原版无拼接）", () => {
    const m = markup("javascript:alert(1)");
    assert.ok(m.startsWith("<span"), `应渲染惰性 span，实得 ${m}`);
    assert.ok(!m.includes("javascript:"), "危险协议不得出现在任何 href");
  });

  test("空串 → 惰性 span（Nm !e 早退）", () => {
    const m = markup("");
    assert.ok(m.startsWith("<span"), `应渲染惰性 span，实得 ${m}`);
  });

  test("https:// 合法 → a 原样透传入参（回归钉：修复后不得回归拼接）", () => {
    const m = markup("https://code.claude.com/docs/en/permission-modes");
    assert.ok(m.startsWith("<a"), `应渲染 a，实得 ${m}`);
    assert.ok(m.includes('href="https://code.claude.com/docs/en/permission-modes"'), "href 原样");
    assert.ok(m.includes(`class="${CLS}"`), "className 透传");
    assert.ok(m.includes(">Docs</a>"), "children 透传");
  });

  test("http:// 合法 → a 原样透传（Nm 白名单含 http:）", () => {
    const m = markup("http://example.com/a");
    assert.ok(m.startsWith("<a"), `应渲染 a，实得 ${m}`);
    assert.ok(m.includes('href="http://example.com/a"'), "href 原样");
  });

  test("合法 URL 含空格 → 原样透传 e 本身（Nm 返回入参，非 URL().href 序列化产物）", () => {
    const m = markup("http://example.com/a b?x=1");
    assert.ok(m.includes('href="http://example.com/a b?x=1"'), `原样入参，实得 ${m}`);
    assert.ok(!m.includes("a%20b"), "不得出现 URL 序列化产物");
  });

  test("点击合法 a → openURL(校验值) + preventDefault + stopPropagation（Mb@266001）", () => {
    const calls: string[] = [];
    const m = mount(
      createElement(ExternalLink, {
        href: "https://code.claude.com/docs",
        openURL: (u: string) => calls.push(u),
        className: CLS,
        children: "Docs",
      }),
    );
    const a = m.container.querySelector("a");
    assert.ok(a, "合法 URL 渲染出 a");
    const captured: { event: MouseEvent | null } = { event: null };
    a.addEventListener("click", (e) => {
      captured.event = e;
    });
    let bodyReached = false;
    const bodyListener = () => {
      bodyReached = true;
    };
    document.body.addEventListener("click", bodyListener);
    try {
      act(() => {
        a.click();
      });
      assert.deepEqual(calls, ["https://code.claude.com/docs"], "openURL 收原样校验值");
      assert.ok(captured.event, "target 相已捕获事件对象");
      assert.equal(captured.event.defaultPrevented, true, "preventDefault（Mb 前半）");
      assert.equal(bodyReached, false, "stopPropagation（Mb 后半）：事件不得冒泡到 body");
    } finally {
      document.body.removeEventListener("click", bodyListener);
      teardown(m);
    }
  });

  test("点击惰性 span → openURL 零调用（span 无 onClick）", () => {
    const calls: string[] = [];
    const m = mount(
      createElement(ExternalLink, {
        href: "code.claude.com/docs",
        openURL: (u: string) => calls.push(u),
        className: CLS,
        children: "Docs",
      }),
    );
    try {
      const span = m.container.querySelector("span");
      assert.ok(span, "无 scheme 渲染出惰性 span");
      assert.equal(span.getAttribute("href"), null, "span 无 href");
      act(() => {
        span.click();
      });
      assert.equal(calls.length, 0, "惰性分支零出站");
    } finally {
      teardown(m);
    }
  });
});
