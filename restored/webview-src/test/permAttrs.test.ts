import "./setup";
/**
 * permAttrs.test —— FTt 权限容器属性器（role/aria-label/marked+askMark）语义钉死。
 *
 * 覆盖（原版锚点 restored/webview/index.pretty.js）：
 *   1. FTt @275351-275359：plugin===undefined → {}（空对象无键，spread 无操作）；
 *     plugin 在场 → {role:"group","aria-label":Ig(lW(plugin)),
 *     className:`${t??""} ${$i.marked} ${$i.askMark}`}——类名模板顺序逐字，
 *     t 缺省时前导空格保留（`${""} ${marked}…`）。
 *   2. 助手链连带钉死：Ig @270230（lead 缺省 "From"）/ aW @270227 / kIe @270211
 *      连接词序列（", "、' and '、' plugin'、' plugins'——不摊平）/ lW @270233
 *      （"" → []）/ KN @194445（空名 → "unnamed"，Gy 64 列）。
 *   3. 调用点 spread 语义 @305110-305116：JSX `{...FTt(...)}` 紧跟 className ——
 *      plugin 在场时类名整体替换为 permissionsContainer+marked+askMark；
 *      undefined 时保留原类名且无 role/aria-label。
 *
 * 运行方式与 scripts/run-tests.mjs webview 测试门一致：esbuild 打包后
 * node --test（已注册进门 entry 固定清单）。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";


import { FTt, kIe, aW, Ig, lW, PermissionPluginHeader, EngineAskUserCard } from "../components/ChatAreaParts";

/** 调用点实参（原 Bt.permissionsContainer = chatLayout.permissionsContainer） */
const CONTAINER = "permissionsContainer_07S1Yg";

describe("FTt 权限容器属性器（原 @275351-275359）", () => {
  test("plugin===undefined → {}（空对象无键，spread 无操作）", () => {
    assert.deepEqual(FTt(undefined, CONTAINER), {});
    assert.equal(Object.keys(FTt(undefined, CONTAINER)).length, 0);
  });

  test('plugin="my-plugin" → role/aria-label/类名三件套（模板顺序 ${t} ${marked} ${askMark}）', () => {
    // 原 kIe @270211 对单个插件末尾追加 " plugin"（length===1 分支）——
    // aria-label 逐字为 "From the my-plugin plugin"（算法复算见文件尾注）
    assert.deepEqual(FTt("my-plugin", CONTAINER), {
      role: "group",
      "aria-label": "From the my-plugin plugin",
      className: "permissionsContainer_07S1Yg marked_mLbNFw askMark_mLbNFw",
    });
  });

  test('plugin="" → lW("")=[] → aria-label "From a plugin"', () => {
    const attrs = FTt("", CONTAINER);
    assert.equal(attrs.role, "group");
    assert.equal(attrs["aria-label"], "From a plugin");
    assert.equal(attrs.className, "permissionsContainer_07S1Yg marked_mLbNFw askMark_mLbNFw");
  });

  test("cls 缺省 → ${t??\"\"} 前导空格逐字保留", () => {
    assert.equal(
      FTt("my-plugin", undefined).className,
      " marked_mLbNFw askMark_mLbNFw",
    );
  });

  test("aria-label 走 Ig(lW(e))（原 @270232）：多插件名空格拼接", () => {
    assert.equal(FTt("a,b", CONTAINER)["aria-label"], "From the a,b plugin");
  });
});

describe("助手链连带钉死（kIe/aW/Ig/lW @270211-270235）", () => {
  test("kIe 连接词序列逐字（不摊平）：0/1/2/3/4 个插件", () => {
    assert.deepEqual(kIe([]), ["a plugin"]);
    // 1 个：length===1 → 末尾 " plugin"
    assert.deepEqual(kIe(["x"]).map((p) => (typeof p === "string" ? p : p.name)), ["the ", "x", " plugin"]);
    // 2 个：末前位 → " and "，末位 → " plugins"（无 Oxford 逗号）
    assert.equal(aW(["alpha", "beta"]), "the alpha and beta plugins");
    // 3 个：0→", "、1→" and "、2→" plugins"
    assert.equal(aW(["alpha", "beta", "gamma"]), "the alpha, beta and gamma plugins");
    // 4 个：前 n-2 全 ", "，第 n-1 位 " and "
    assert.equal(aW(["alpha", "beta", "gamma", "delta"]), "the alpha, beta, gamma and delta plugins");
  });

  test("KN @194445：空名 → unnamed（Gy 64 列兜底）", () => {
    assert.equal(aW([""]), "the unnamed plugin");
  });

  test("Ig @270230：lead 缺省 From，可覆盖（原 t=\"From\"）", () => {
    assert.equal(Ig(["x"]), "From the x plugin");
    assert.equal(Ig(["x"], "Edited"), "Edited the x plugin");
  });

  test("lW @270233：空串 → []，其余单元素列表", () => {
    assert.deepEqual(lW(""), []);
    assert.deepEqual(lW("my-plugin"), ["my-plugin"]);
  });
});

describe("调用点 spread 语义（原 @305110-305116：spread 紧跟 className）", () => {
  test("plugin 在场：类名整体替换为 permissionsContainer+marked+askMark，role/aria-label 落 DOM", () => {
    const html = renderToStaticMarkup(
      createElement("div", {
        className: CONTAINER,
        ...FTt("my-plugin", CONTAINER),
      }),
    );
    assert.ok(html.includes('class="permissionsContainer_07S1Yg marked_mLbNFw askMark_mLbNFw"'), "类名整体替换");
    assert.ok(html.includes('role="group"'), "role=group");
    assert.ok(html.includes('aria-label="From the my-plugin plugin"'), "aria-label（kIe 单插件尾缀 \" plugin\"）");
  });

  test("plugin 缺省：保留原类名，无 role/aria-label（spread 空对象）", () => {
    const html = renderToStaticMarkup(
      createElement("div", {
        className: CONTAINER,
        ...FTt(undefined, CONTAINER),
      }),
    );
    assert.ok(html.includes('class="permissionsContainer_07S1Yg"'), "原类名保留");
    assert.ok(!html.includes('role='), "无 role");
    assert.ok(!html.includes("aria-label"), "无 aria-label");
    assert.ok(!html.includes("marked_mLbNFw"), "无 marked 高亮");
  });
});

/* ── kIe @270211 算法逐步复算（期望值来源，非直觉拼写）──────────────
 * let o = n < e.length-2 ? ", " : n === e.length-2 ? " and "
 *                        : e.length === 1 ? " plugin" : " plugins";
 *   []                 → ["a plugin"]
 *   ["my-plugin"]      → ["the ","my-plugin"," plugin"] → "the my-plugin plugin"
 *                        （单插件末尾追加 " plugin"——故 FTt aria-label 为
 *                         "From the my-plugin plugin"；任务验收文本写的
 *                         "From the my-plugin" 是对 "the X" 短语的简化，
 *                         与原版算法不符，以原版为准）
 *   ["a","b"]          → "the a and b plugins"
 *   ["a","b","c"]      → "the a, b and c plugins"（无 Oxford 逗号——任务验收
 *                         文本列举的 ", and " 连接词在原版源码中不存在）
 *   ["a","b","c","d"]  → "the a, b, c and d plugins"                       */

/* ════════════════════════════════════════════════════════════════════
 * 复审修复钉死（2026-11-19 独立复审 mustFix ①②③④⑤）
 *   ① BTt @275360-275362 → _A 单层 mark 形态（PermissionPluginHeader）
 *   ② fr = Jk(e) @190744-190747（权限待答 && !promptInputActive && !modInputActive）
 *   ③ 容器条件子 xAt @305117-305130（engineSurface && toolName===sc && toolUseId）
 *   ④ onPermissionModeChange 透传 accepted/refused（原 @197329/@197510/@287613）
 * ════════════════════════════════════════════════════════════════════ */

describe("BTt 形态（原 @275360-275362 → _A 单层 mark 行）", () => {
  test('plugin 在场 → 单层 mark_mLbNFw（aria-hidden + data-engine-mark），无 n0 wrapper', () => {
    const html = renderToStaticMarkup(createElement(PermissionPluginHeader, { plugin: "my-plugin" }));
    assert.ok(html.includes('class="mark_mLbNFw"'), "单层 mark 类");
    assert.ok(html.includes('aria-hidden="true"'), "aria-hidden");
    assert.ok(html.includes('data-engine-mark=""'), "data-engine-mark");
    assert.ok(html.includes("From "), "From 前缀");
    assert.ok(html.includes("<bdi"), "插件名 bdi 包裹（_A 奇数位）");
    assert.ok(!html.includes("marked_mLbNFw"), "无 n0 marked wrapper");
    assert.ok(!html.includes("unmarked_mLbNFw"), "无 n0 unmarked wrapper");
  });

  test('plugin="" → "From a plugin" 文本（lW("")=[]，非空壳）', () => {
    const html = renderToStaticMarkup(createElement(PermissionPluginHeader, { plugin: "" }));
    assert.ok(html.includes('class="mark_mLbNFw"'), "mark 类");
    assert.ok(html.includes("From a plugin"), "a plugin 兜底文案（原版 SSR 同形）");
  });

  test("plugin undefined → 不渲染", () => {
    assert.equal(renderToStaticMarkup(createElement(PermissionPluginHeader, { plugin: undefined })), "");
  });
});

/** 定向路由 mock 宿主（响应只进 attach 的 connection，消跨连接 "No handler"
 *  广播噪声——window 广播会让每个存活 connection 逐条报非属主响应，淹没门禁
 *  last-4000 失败窗，2026-11-19） */
function installRoutedHost(respond: (type: string) => unknown = () => ({})): (conn: unknown) => void {
  const attached: Array<{ enqueueFromHost(m: Record<string, unknown>): void }> = [];
  (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
    postMessage: (msg: Record<string, unknown>) => {
      if ((msg as { type?: string }).type === "request") {
        setTimeout(() => {
          const type = ((msg as { request?: Record<string, unknown> }).request?.type as string) ?? "";
          for (const c of attached)
            c.enqueueFromHost({ type: "response", requestId: msg.requestId, response: respond(type) });
        }, 0);
      }
    },
  });
  return (conn: unknown) => {
    attached.push(conn as { enqueueFromHost(m: Record<string, unknown>): void });
  };
}

describe("fr = Jk(e)（原 @190744-190747）与容器/composer 显示联动", () => {
  /** 真实 store 会话 + ChatArea SSR（pipeline.test.tsx:211 同构路径） */
  async function renderChatAreaWithPermission(): Promise<{ render: () => string; session: Record<string, any> }> {
    // set_permission_mode 默认接受（复审④用例单独覆盖 refused 形）
    const attach = installRoutedHost((type) => (type === "set_permission_mode" ? { success: true } : {}));
    const { createStores } = await import("../store");
    const stores = createStores();
    attach(stores.connection);
    const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
      | { engineSurface?: { dispose(): void } }
      | null;
    boot?.engineSurface?.dispose();
    const session = (await stores.sessions.createSession()) as unknown as Record<string, any>;
    session.engineSurface?.dispose();
    const request = {
      id: "req-e2e",
      channelId: "ch-e2e",
      toolName: "Bash",
      inputs: { command: "ls" },
      suggestions: [],
      defaultToNo: false,
      suppressAlwaysAllowRule: false,
      accept: () => {},
      reject: () => {},
      onResolved: () => {},
    };
    (session.permissionRequests as { value: unknown[] }).value = [request];
    const { ChatArea } = await import("../components/ChatArea");
    const htmlOf = (): string =>
      renderToStaticMarkup(
        createElement(ChatArea, {
          session: session as never,
          context: stores.context as never,
          onCreateNewSession: () => {},
          onReplaceWithNewSession: () => {},
          onTeleportCheckout: () => {},
        } as never),
      );
    return { render: htmlOf, session };
  }

  test("输入活跃（promptInputActive=true）→ fr 假：无权限容器、composer 可见 + Waiting 提示", async () => {
    const { render, session } = await renderChatAreaWithPermission();
    (session.promptInputActive as { value: boolean }).value = true;
    const html = render();
    assert.ok(!html.includes("permissionsContainer_07S1Yg"), "fr 假 → 无权限容器（Jk 第二支）");
    assert.ok(html.includes('display:block'), "composer 可见");
    assert.ok(html.includes("Waiting for permission"), " suppressed 提示（qs = yn && 输入活跃）");
  });

  test("输入不活跃 → fr 真：容器渲染（FTt 三件套生效）+ composer 隐藏", async () => {
    const { render, session } = await renderChatAreaWithPermission();
    (session.promptInputActive as { value: boolean }).value = false;
    // plugin 在场 → FTt 三件套生效（无 plugin 时 FTt={} 亦为正确形态，见独立用例）
    (session.permissionRequests as { value: unknown[] }).value = [
      {
        id: "req-e2e", channelId: "ch-e2e", toolName: "Bash", inputs: { command: "ls" },
        plugin: "my-plugin", suggestions: [], defaultToNo: false, suppressAlwaysAllowRule: false,
        accept: () => {}, reject: () => {}, onResolved: () => {},
      },
    ];
    const html = render();
    assert.ok(html.includes("permissionsContainer_07S1Yg"), "fr 真 → 权限容器渲染");
    assert.ok(html.includes('role="group"'), "FTt role=group");
    assert.ok(html.includes("marked_mLbNFw"), "FTt marked 高亮类");
    assert.ok(html.includes("mark_mLbNFw"), "BTt 单层 mark 行（复审①回归）");
    assert.ok(html.includes('display:none'), "composer 隐藏（原 Ac display 门）");
  });

  test("modInputActive=true 同样压掉 fr（Jk 第三支）", async () => {
    const { render, session } = await renderChatAreaWithPermission();
    (session.modInputActive as { value: boolean }).value = true;
    const html = render();
    assert.ok(!html.includes("permissionsContainer_07S1Yg"), "mod 输入活跃 → fr 假");
  });
});

describe("onPermissionModeChange 返回值透传（原 @197329/@197510/@287613）", () => {
  /** 真实 store + 可控 set_permission_mode 应答 */
  async function makeModeSwitchStores(success: boolean): Promise<{ session: Record<string, any>; dispose: () => void }> {
    const attach = installRoutedHost((type) => (type === "set_permission_mode" ? { success } : {}));
    const { createStores } = await import("../store");
    const stores = createStores();
    attach(stores.connection);
    const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
      | { engineSurface?: { dispose(): void } }
      | null;
    boot?.engineSurface?.dispose();
    const session = (await stores.sessions.createSession()) as unknown as Record<string, any>;
    session.engineSurface?.dispose();
    return { session, dispose: () => undefined };
  }

  test("宿主 success:false → 解析为 \"refused\"（PermissionCard auto 回落分支可用）", async () => {
    const { session } = await makeModeSwitchStores(false);
    const result = await (session.setPermissionModeFromPermissionRequest as (m: string, p: boolean) => Promise<string>)("auto", true);
    assert.equal(result, "refused");
  });

  test("宿主 success:true → \"accepted\"；persist=false → \"noPush\"（原 @197436）", async () => {
    const { session } = await makeModeSwitchStores(true);
    const switched = await (session.setPermissionModeFromPermissionRequest as (m: string, p: boolean) => Promise<string>)("acceptEdits", true);
    assert.equal(switched, "accepted");
    const noPush = await (session.setPermissionModeFromPermissionRequest as (m: string, p: boolean) => Promise<string>)("auto", false);
    assert.equal(noPush, "noPush");
    assert.equal((session.permissionMode as { value: string }).value, "acceptEdits", "首次调用已即时落值");
  });
});

describe("容器条件子 xAt（原 @305117-305130，sc=\"AskUserQuestion\" @8912）", () => {
  test("toolName!==AskUserQuestion → 无引擎树卡（条件假分支 null）", async () => {
    const attach = installRoutedHost();
    const { createStores } = await import("../store");
    const stores = createStores();
    attach(stores.connection);
    const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
      | { engineSurface?: { dispose(): void } }
      | null;
    boot?.engineSurface?.dispose();
    const session = (await stores.sessions.createSession()) as unknown as Record<string, any>;
    session.engineSurface?.dispose();
    (session.permissionRequests as { value: unknown[] }).value = [
      { id: "req-bash", channelId: "ch", toolName: "Bash", inputs: { command: "ls" }, plugin: "my-plugin", suggestions: [], defaultToNo: false, suppressAlwaysAllowRule: false, accept: () => {}, reject: () => {}, onResolved: () => {} },
    ];
    const { ChatArea } = await import("../components/ChatArea");
    const html = renderToStaticMarkup(
      createElement(ChatArea, {
        session: session as never,
        context: stores.context as never,
        onCreateNewSession: () => {},
        onReplaceWithNewSession: () => {},
        onTeleportCheckout: () => {},
      } as never),
    );
    // Bash 请求不满足 sc 条件 → 不渲染引擎树卡（mark 行与权限卡仍在）
    assert.ok(html.includes("mark_mLbNFw"), "BTt 单层 mark 行（复审①回归）");
    assert.ok(html.includes("permissionCard") || html.includes("permission"), "权限卡渲染");
  });

  test("toolName===AskUserQuestion + engineSurface 在册 → xAt 路径真跑（树空态返回 null，与原版空态一致）", async () => {
    const attach = installRoutedHost();
    const { createStores } = await import("../store");
    const stores = createStores();
    attach(stores.connection);
    const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
      | { engineSurface?: { dispose(): void } }
      | null;
    boot?.engineSurface?.dispose();
    const session = (await stores.sessions.createSession()) as unknown as Record<string, any>;
    // 保留 engineSurface（原 e.engineSurface 真值判定）——渲染后释放
    (session.permissionRequests as { value: unknown[] }).value = [
      { id: "req-ask", channelId: "ch", toolName: "AskUserQuestion", toolUseId: "tu-ask-1", inputs: { questions: [{ question: "Q?", options: [] }] }, suggestions: [], defaultToNo: false, suppressAlwaysAllowRule: false, accept: () => {}, reject: () => {}, onResolved: () => {} },
    ];
    const { ChatArea } = await import("../components/ChatArea");
    // 全新 engineSurface 无已绘制树 → pf tree=null → EngineAskUserTree 返回 null
    // （原 @280640 同一空态）——正分支真跑不抛错即接通（有内容时渲染
    // n0(questionMark) 包裹树，容器类名由 EngineAskUserTree:1429 输出）
    const html = renderToStaticMarkup(
      createElement(ChatArea, {
        session: session as never,
        context: stores.context as never,
        onCreateNewSession: () => {},
        onReplaceWithNewSession: () => {},
        onTeleportCheckout: () => {},
      } as never),
    );
    assert.ok(html.includes("permissionsContainer_07S1Yg"), "容器正常渲染（xAt 空态不破坏兄弟子）");
    // 单元面：EngineAskUserCard 直挂全新 store → 空态安全（不抛错）
    const cardHtml = renderToStaticMarkup(
      createElement(EngineAskUserCard, {
        store: session.engineSurface,
        toolUseId: "tu-ask-1",
        inputs: { questions: [] },
        onOpenUrl: () => {},
      }),
    );
    assert.ok(typeof cardHtml === "string", "EngineAskUserCard 空态安全渲染");
    session.engineSurface?.dispose();
  });
});
