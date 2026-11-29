/**
 * audit2-banners.test —— audit 批次②横幅域（PermissionBanners.tsx）四项修复的钉死测试。
 *
 * 修复项与原体锚点（restored/webview/index.pretty.js 行号）：
 *   ① QMe 解析器错位：原 `const QMe = KMe`（别名冒充）→ 真身 @178081-178090
 *      （overagesEnabled 非 boolean → undefined；modelName 过 hue 门控 @178072；
 *        balanceCents Number.isFinite 否则 null；currency typeof string 否则 null）
 *   ② Learn more href 用错常量：Fable 横幅 Learn more 应为 nPe @178155-178156
 *      （购买分支保持 P$ @186327 = FABLE_USAGE_URL 不动）
 *   ③ Ch 外链组件对齐原体 Ch @266013-266024 + Nm @190244-190253 + Mb @265999-266001：
 *      new URL 解析 + 仅 http:/https: 放行且原样返回入参否则 undefined；
 *      校验失败惰性 span（无 href/onClick）；onClick 补 preventDefault + stopPropagation
 *   ④ yRn/Paragraph @282024-282051：split 后每段包 keyed span，o>0 段前放 Ch 链接
 *      （每个 URL 出现处都成链）
 *
 * 契约参照 audit-fixes.test.ts：真实 createStores 会话（logEvent 出站捕获）+ jsdom
 * 事件回注；组件挂载用 act+createRoot（recovered-DPt.test.ts 同法）。
 * 常量/锚点全部机器提取自原体（不手抄）。
 * 运行（单文件）：esbuild --bundle 本文件 --platform=node --format=cjs --jsx=automatic
 *   --external:jsdom --outfile=audit2-banners.test.cjs 后 node --test（outfile 落仓库根）。
 */

import "./setup";
import { flushBootSession, installDefaultVsCodeHost } from "./setup";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test, describe } from "node:test";
import { act, createElement, type ReactElement } from "react";
import { createRoot } from "react-dom/client";

import { createStores } from "../store";
import { AutoModeFallbackBanner, Ch, FableOverageConsentBanner } from "../components/PermissionBanners";

type Stores = ReturnType<typeof createStores>;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* ---------------- 原体机器提取（权威 restored/webview/index.pretty.js） ---------------- */

/** 从 cwd 向上逐级找仓库文件（仓库根或 restored/ 下运行均可） */
function repoPath(rel: string): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    const p = join(dir, rel);
    if (existsSync(p)) return p;
    dir = dirname(dir);
  }
  return rel; // 让 readFileSync 自己抛错并暴露 cwd
}

let prettyCache: string[] | undefined;
function prettyLines(): string[] {
  if (!prettyCache) prettyCache = readFileSync(repoPath("webview/index.pretty.js"), "utf8").split("\n");
  return prettyCache;
}
/** 原体行区间（1-based 含端点） */
function originalBlock(start: number, end: number): string {
  return prettyLines().slice(start - 1, end).join("\n");
}

/** nPe @178155-178156 —— Fable 横幅 Learn more 外链 */
const NPE = (() => {
  const m = originalBlock(178155, 178156).match(/"(https:\/\/support\.claude\.com\/en\/articles\/[^"]+)"/);
  assert.ok(m, "原体 @178155-178156 未提取到 nPe 字面量");
  return m![1]!;
})();
/** P$ @186327 —— 购买分支 URL（= FABLE_USAGE_URL） */
const P_DOLLAR = (() => {
  const m = originalBlock(186327, 186327).match(/"(https:\/\/claude\.ai\/settings\/usage)"/);
  assert.ok(m, "原体 @186327 未提取到 P$ 字面量");
  return m![1]!;
})();

describe("audit2 原体锚点存在性（机器提取，防行号漂移）", () => {
  test("hue/CWt @178071-178079：家族清单 + \"<家族> <数字>\" 判定", async () => {
    const block = originalBlock(178071, 178079);
    assert.match(block, /^var CWt = \["Fable", "Haiku", "Mythos", "Opus", "Sonnet"\];/);
    assert.match(block, /function hue\(e\) \{/);
    assert.match(block, /Number\.isFinite\(Number\(n\)\)/);
  });
  test("QMe @178081-178090：boolean 守卫 / hue 门控 / balanceCents / currency", async () => {
    const block = originalBlock(178081, 178090);
    assert.match(block, /^function QMe\(e\) \{/);
    assert.match(block, /typeof t !== "boolean"\) return/);
    assert.match(block, /\.\.\.\(hue\(n\) && \{ modelName: n \}\)/);
    assert.match(block, /typeof i === "number" && Number\.isFinite\(i\) \? i : null/);
    assert.match(block, /typeof o === "string" \? o : null/);
  });
  test("dDt @282124+：QMe(t.payload) 调用 + Learn more href: nPe + 购买分支 n(P$)", async () => {
    const block = originalBlock(282124, 282190);
    assert.match(block, /At\(\(\) => QMe\(t\.payload\), \[t\]\)/);
    assert.match(block, /href: nPe,/);
    assert.match(block, /n\(P\$\)/);
  });
  test("Nm @190244-190253：new URL + http/https 放行且原样返回入参", async () => {
    const block = originalBlock(190244, 190253);
    assert.match(block, /function Nm\(e\) \{/);
    assert.match(block, /let t = new URL\(e\);/);
    assert.match(block, /t\.protocol === "http:" \|\| t\.protocol === "https:"\) return e;/);
  });
  test("Mb @265999-266001：preventDefault + stopPropagation", async () => {
    assert.match(originalBlock(265999, 266001), /e\.preventDefault\(\), e\.stopPropagation\(\)/);
  });
  test("Ch @266013-266024：Nm 规整 + 惰性 span + (Mb(r), t(o))", async () => {
    const block = originalBlock(266013, 266024);
    assert.match(block, /let o = Nm\(e\);/);
    assert.match(block, /if \(!o\) return m\("span", \{ className: n, children: i \}\);/);
    assert.match(block, /\(Mb\(r\), t\(o\)\)/);
  });
  test("yRn @282024-282051：split + keyed span + o>0 段前 Ch", async () => {
    const block = originalBlock(282024, 282051);
    assert.match(block, /function yRn\(\{ text: e, helpUrl: t, openURL: n \}\) \{/);
    assert.match(block, /\.split\(t\)/);
    assert.match(block, /k\(\s*"span",/);
    assert.match(block, /o > 0/);
    assert.match(block, /m\(Ch, \{/);
  });
  test("常量值：nPe=support 文章 / P$=claude.ai/settings/usage", async () => {
    assert.equal(NPE, "https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans");
    assert.equal(P_DOLLAR, "https://claude.ai/settings/usage");
  });
});

/* ---------------- 测试桩与挂载工具 ---------------- */

/** 真实 createStores 会话 + 出站捕获（audit-fixes 同法） */
function makeStores(): { stores: Stores; outbound: Array<Record<string, unknown>>; logEvents: () => Array<{ eventName: string; eventData: Record<string, unknown> }> } {
  installDefaultVsCodeHost();
  const stores = createStores();
  const outbound: Array<Record<string, unknown>> = [];
  (stores.connection as unknown as { api: { postMessage: (m: unknown) => void } }).api = {
    postMessage: (m: unknown) => outbound.push(m as Record<string, unknown>),
  };
  const logEvents = () =>
    outbound
      .filter(
        (m) =>
          (m as { type?: string }).type === "request" &&
          (m as { request?: { type?: string } }).request?.type === "log_event",
      )
      .map((m) => (m as { request: { eventName: string; eventData: Record<string, unknown> } }).request);
  return { stores, outbound, logEvents };
}

/** 取/建会话并固定通道（audit-fixes withSession 同法） */
async function withSession(stores: Stores): Promise<Record<string, any>> {
  // patch1（createSession await opened @200352）：先消化 boot 激活链再 peek
  await flushBootSession();
  let session = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as Record<string, any> | null;
  if (!session) session = (stores.sessions as unknown as { createSession(): unknown }).createSession() as Record<string, any>;
  session.sessionId.value = "sess-audit2-banners";
  (session as unknown as { __setClaudeChannelId(v: string | undefined): void }).__setClaudeChannelId("test-ch");
  return session;
}

/** 横幅请求桩：记录 complete/cancel */
function makeRequest(payload: unknown) {
  const req = {
    payload,
    completed: [] as string[],
    cancelled: 0,
    complete(choice: string) {
      req.completed.push(choice);
    },
    cancel() {
      req.cancelled += 1;
    },
  };
  return req;
}

type Mounted = {
  container: HTMLDivElement;
  q: (sel: string) => Element | null;
  qa: (sel: string) => Element[];
  text: () => string;
  /** act 包裹的 click（recovered-DPt 同法）；返回 dispatchEvent 结果（false=默认行为被阻止） */
  click: (el: Element) => boolean;
  unmount: () => void;
};

function mount(el: ReactElement): Mounted {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(el);
  });
  const m: Mounted = {
    container,
    q: (sel) => container.querySelector(sel),
    qa: (sel) => Array.from(container.querySelectorAll(sel)),
    text: () => container.textContent ?? "",
    click: (target) => {
      let result = true;
      act(() => {
        result = target.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
      });
      return result;
    },
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
  return m;
}

async function mountFableBanner(
  payload: unknown,
  stores: Stores,
  urls: string[],
): Promise<{ m: Mounted; req: ReturnType<typeof makeRequest> }> {
  const session = await withSession(stores);
  const req = makeRequest(payload);
  const m = mount(
    createElement(FableOverageConsentBanner, {
      session: session as never,
      request: req as never,
      openURL: (u: string) => urls.push(u),
    }),
  );
  return { m, req };
}

/* ---------------- ① QMe 解析器（原体 @178081-178090 + hue @178072-178079） ---------------- */

describe("audit2① QMe 真身（fable payload 归一）", () => {
  test("overagesEnabled 非 boolean → view undefined → 横幅取消（render null + request.cancel）", async () => {
    const { stores, logEvents } = makeStores();
    const urls: string[] = [];
    const cases = [
      { overagesEnabled: "true", modelName: "Fable", balanceCents: 0, currency: "USD" },
      { overagesEnabled: 1, modelName: "Fable" },
      {},
    ];
    for (const payload of cases) {
      const { m, req } = await mountFableBanner(payload, stores, urls);
      try {
        assert.equal(m.text(), "", "dDt @282140 无 view 返回 null");
        assert.equal(req.cancelled, 1, "dDt @282137-282139 effect 取消横幅");
        assert.equal(req.completed.length, 0);
        assert.deepEqual(logEvents(), [], "取消路径不发 shown 埋点");
      } finally {
        m.unmount();
      }
    }
  });

  test("hue 通过（\"Opus 4.5\"）→ modelName 透传，tPe 出 consent 问句与余额", async () => {
    const { stores } = makeStores();
    const urls: string[] = [];
    const { m, req } = await mountFableBanner(
      { overagesEnabled: true, modelName: "Opus 4.5", balanceCents: 12345, currency: "USD" },
      stores,
      urls,
    );
    try {
      assert.ok(m.text().includes("Continue on Opus 4.5 with usage credits?"), "标题含透传模型名");
      assert.ok(m.text().includes("you have $123.45 in credits"), "balanceCents 12345 → $123.45");
      assert.ok(m.text().includes("Continue with Opus 4.5"), "primaryLabel 含模型名");
      assert.equal(req.cancelled, 0);
    } finally {
      m.unmount();
    }
  });

  test("hue 拒绝（非 \"<家族> <数字>\" 形态）→ modelName 键缺失 → tPe 回退 \"Fable\"", async () => {
    const { stores } = makeStores();
    const urls: string[] = [];
    const { m } = await mountFableBanner(
      { overagesEnabled: true, modelName: "claude-opus-4-5", balanceCents: null, currency: null },
      stores,
      urls,
    );
    try {
      assert.ok(m.text().includes("Continue on Fable with usage credits?"), "hue 失败回退 Fable");
      assert.ok(m.text().includes(", billed separately from your plan"), "balanceCents null → 无余额后缀");
    } finally {
      m.unmount();
    }
  });

  test("hue 边界：\"Sonnet 4.5\" 放行 / \"Sonnet 4.5 fast\" 与 \"Sonnet\" 前缀非数字拒绝", async () => {
    const { stores } = makeStores();
    const urls: string[] = [];
    const pass = await mountFableBanner(
      { overagesEnabled: true, modelName: "Sonnet 4.5", balanceCents: NaN },
      stores,
      urls,
    );
    try {
      assert.ok(pass.m.text().includes("Continue on Sonnet 4.5 with usage credits?"), "\"<家族> <数字>\" 放行");
      assert.ok(pass.m.text().includes(", billed separately from your plan"), "balanceCents NaN → Number.isFinite 否 → null");
    } finally {
      pass.m.unmount();
    }
    const reject = await mountFableBanner(
      { overagesEnabled: true, modelName: "Sonnet 4.5 fast", balanceCents: null },
      stores,
      urls,
    );
    try {
      assert.ok(reject.m.text().includes("Continue on Fable with usage credits?"), "尾段非纯数字拒绝");
    } finally {
      reject.m.unmount();
    }
  });

  test("balanceCents=0 + currency 非字符串 → blocked 分支，YMe 回退 USD（$0.00）", async () => {
    const { stores } = makeStores();
    const urls: string[] = [];
    const { m } = await mountFableBanner(
      { overagesEnabled: true, modelName: "Fable", balanceCents: 0, currency: 42 },
      stores,
      urls,
    );
    try {
      assert.ok(m.text().includes("Fable requires usage credits"), "blocked 分支标题");
      assert.ok(m.text().includes("you have $0.00 in credits"), "currency 42 → null → USD");
    } finally {
      m.unmount();
    }
  });
});

/* ---------------- ② Learn more href = nPe（原体 @178155-178156；dDt @282171） ---------------- */

describe("audit2② Fable 横幅外链指向", () => {
  test("Learn more 锚点 href = nPe；点击 openURL 收到 nPe（购买分支仍 P$）", async () => {
    const { stores, logEvents } = makeStores();
    const urls: string[] = [];
    const { m, req } = await mountFableBanner(
      { overagesEnabled: true, modelName: "Fable", balanceCents: 0, currency: "USD" },
      stores,
      urls,
    );
    try {
      const learnMore = m.qa("a").find((a) => a.textContent === "Learn more");
      assert.ok(learnMore, "Learn more 锚点存在");
      assert.equal(learnMore!.getAttribute("href"), NPE, "原体 @282171 href: nPe");
      m.click(learnMore!);
      assert.ok(urls.includes(NPE), "openURL 收到 nPe");
      const buy = m.qa("button").find((b) => b.textContent === "Buy usage credits on claude.ai");
      assert.ok(buy, "blocked 分支 primaryLabel = XMe");
      m.click(buy!);
      assert.ok(urls.includes(P_DOLLAR), "购买分支仍 P$ @186327（dDt buy_opened → n(P$)）");
      assert.equal(req.completed[0], "consent");
      assert.ok(logEvents().some((e) => e.eventName === "fable_overage_consent_prompt_buy_opened"));
    } finally {
      m.unmount();
    }
  });

  test("consent 分支 primary（Continue with Fable）不出站 openURL，complete('consent')", async () => {
    const { stores } = makeStores();
    const urls: string[] = [];
    const { m, req } = await mountFableBanner(
      { overagesEnabled: true, modelName: "Fable", balanceCents: 5000, currency: "USD" },
      stores,
      urls,
    );
    try {
      const primary = m.qa("button").find((b) => b.textContent === "Continue with Fable");
      assert.ok(primary, "consent 分支 primaryLabel");
      m.click(primary!);
      assert.deepEqual(urls, [], "consent 点击不开外链");
      assert.deepEqual(req.completed, ["consent"]);
    } finally {
      m.unmount();
    }
  });
});

/* ---------------- ③ Ch 外链校验（Ch @266013 + Nm @190244 + Mb @265999） ---------------- */

describe("audit2③ Ch 外链组件", () => {
  test("https 原样放行：href 原参透传、openURL 收原参、preventDefault、stopPropagation 到不了 document", async () => {
    const urls: string[] = [];
    const m = mount(createElement(Ch, { href: "https://example.com/docs", openURL: (u: string) => urls.push(u), className: "c1" }, "docs"));
    try {
      const a = m.q("a");
      assert.ok(a, "合法 https 渲染 <a>");
      assert.equal(a!.getAttribute("href"), "https://example.com/docs", "原样返回入参（不重写）");
      assert.equal(a!.getAttribute("class"), "c1");
      const docHits: number[] = [];
      const docListener = () => docHits.push(1);
      document.addEventListener("click", docListener);
      let defaultPrevented = false;
      m.container.addEventListener("click", (e) => {
        defaultPrevented = (e as MouseEvent).defaultPrevented;
      });
      try {
        const dispatchResult = m.click(a!);
        assert.equal(dispatchResult, false, "Mb @266001 preventDefault（dispatchEvent 返回 false）");
        assert.equal(defaultPrevented, true, "Mb @266001 preventDefault（native defaultPrevented）");
        assert.deepEqual(docHits, [], "Mb @266001 stopPropagation——document 收不到冒泡");
        assert.deepEqual(urls, ["https://example.com/docs"], "openURL 收到原参");
      } finally {
        document.removeEventListener("click", docListener);
      }
    } finally {
      m.unmount();
    }
  });

  test("非法输入 → 惰性 span（无 href/onClick 语义、不渲染 <a>）：javascript: / ftp: / 裸域名 / 大写协议原样放行", async () => {
    const urls: string[] = [];
    const openURL = (u: string) => urls.push(u);
    // javascript: 协议 → span（修复前 normalizeUrl 拼接出 https://javascript:alert(1) 的 <a>）
    const js = mount(createElement(Ch, { href: "javascript:alert(1)", openURL }, "doc"));
    try {
      assert.equal(js.q("a"), null, "javascript: 不渲染 <a>");
      const span = js.q("span");
      assert.ok(span, "渲染惰性 span");
      assert.equal(span!.getAttribute("href"), null, "span 无 href");
      assert.equal(span!.getAttribute("class"), null, "无 className 时 span 无类");
      js.click(span!);
      assert.deepEqual(urls, [], "span 无 onClick——openURL 不触发");
    } finally {
      js.unmount();
    }
    // ftp: 协议 → span
    const ftp = mount(createElement(Ch, { href: "ftp://example.com/x", openURL }, "doc"));
    try {
      assert.equal(ftp.q("a"), null, "ftp: 不渲染 <a>");
    } finally {
      ftp.unmount();
    }
    // 裸域名（无协议）→ span（修复前拼接 https://claude.ai/docs 的 <a>）
    const bare = mount(createElement(Ch, { href: "claude.ai/docs", openURL }, "doc"));
    try {
      assert.equal(bare.q("a"), null, "裸域名不渲染 <a>（Nm 不补 https）");
    } finally {
      bare.unmount();
    }
    // 大写协议 → new URL 解析 protocol==="http:" → 放行且原样返回入参
    const upper = mount(createElement(Ch, { href: "HTTP://EXAMPLE.COM/x", openURL }, "doc"));
    try {
      const a = upper.q("a");
      assert.ok(a, "大写 http: 经 new URL 判定为 http 协议");
      assert.equal(a!.getAttribute("href"), "HTTP://EXAMPLE.COM/x", "原样返回入参（修复前被拼接改写）");
    } finally {
      upper.unmount();
    }
  });

  test("空 href → span", async () => {
    const urls: string[] = [];
    const m = mount(createElement(Ch, { href: "", openURL: (u: string) => urls.push(u) }, "doc"));
    try {
      assert.equal(m.q("a"), null);
      assert.ok(m.q("span"));
      assert.deepEqual(urls, []);
    } finally {
      m.unmount();
    }
  });
});

/* ---------------- ④ yRn 段落（原体 @282024-282051） ---------------- */

describe("audit2④ yRn 段落渲染", () => {
  const HELP = "https://docs.claude.com/en/docs/auto";

  async function mountAuto(paragraphs: string[], helpUrl: string | null) {
    const { stores, logEvents } = makeStores();
    const session = await withSession(stores);
    const urls: string[] = [];
    const req = makeRequest({
      title: "Auto fallback",
      paragraphs,
      helpUrl,
      gatewayHost: "gw.example.com",
    });
    const m = mount(
      createElement(AutoModeFallbackBanner, {
        session: session as never,
        request: req as never,
        openURL: (u: string) => urls.push(u),
      }),
    );
    return { m, urls, logEvents };
  }

  test("helpUrl 出现两次 → 每个 URL 出现处都成链（2 个 a），每段包 keyed span（3 个 span），全文保留", async () => {
    const text = `Read the docs at ${HELP}, then ${HELP} again.`;
    const { m, urls } = await mountAuto([text], HELP);
    try {
      const body = m.qa("p").find((p) => (p.textContent ?? "").includes("Read the docs at"));
      assert.ok(body, "正文段落存在");
      assert.equal(m.qa("a").length, 2, "每个 URL 出现处一个链接（修复前只 1 个）");
      const spans = m.qa("span").filter((s) => s.parentElement === body);
      assert.equal(spans.length, 3, "split 出 3 段各包一个 span（修复前无 span）");
      assert.equal(
        body!.textContent,
        text,
        "段落全文逐字保留（segment + 链接文本交替）",
      );
      for (const a of m.qa("a")) {
        assert.equal(a.getAttribute("href"), HELP, "链接 href = helpUrl");
        assert.equal(a.textContent, HELP, "链接文本 = helpUrl");
      }
      assert.deepEqual(urls, [], "未点击不出站");
    } finally {
      m.unmount();
    }
  });

  test("helpUrl 出现一次 → 首 span 无链接、次 span 带 Ch 链接", async () => {
    const text = `Start ${HELP} end`;
    const { m } = await mountAuto([text], HELP);
    try {
      assert.equal(m.qa("a").length, 1, "单次出现一个链接");
      const body = m.qa("p").find((p) => (p.textContent ?? "").includes("Start "));
      assert.ok(body);
      const spans = m.qa("span").filter((s) => s.parentElement === body);
      assert.equal(spans.length, 2, "两段各包一个 span");
      assert.equal(spans[0]!.querySelector("a"), null, "o=0 段前无链接（原体 @282036）");
      assert.ok(spans[1]!.querySelector("a"), "o=1 段前有链接");
    } finally {
      m.unmount();
    }
  });

  test("helpUrl null → 纯文本 <p>（无 a 无 span）", async () => {
    const { m } = await mountAuto(["No links here"], null);
    try {
      assert.equal(m.qa("a").length, 0, "helpUrl null 不渲染链接");
      assert.ok(m.text().includes("No links here"), "正文即纯文本");
      assert.ok(!m.text().includes("Auto mode is using"), "title 有值 → 不触发 GMe 兜底文案");
    } finally {
      m.unmount();
    }
  });

  test("文本不含 helpUrl → 纯文本 <p>，helpUrl 不重复展示在段内", async () => {
    const { m } = await mountAuto(["No mention here"], HELP);
    try {
      const body = m.qa("p").find((p) => (p.textContent ?? "").includes("No mention here"));
      assert.ok(body, "正文段落存在");
      assert.equal(body!.querySelector("a"), null, "不含 helpUrl 的段落无内联链接");
      assert.ok(m.text().includes("Learn more"), "urlAlreadyShown=false → 尾部独立 Learn more 段");
    } finally {
      m.unmount();
    }
  });
});
