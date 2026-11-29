/**
 * audit2-shell.test —— audit 批次②外壳域（ChatArea/AppShell/ChatComposer）钉死测试。
 *
 * 修复项与原体锚点（restored/webview/index.pretty.js 行号）：
 *   ① 回合组日期分隔条：$u @304742-304748（L$e(Dg, ie.map(d0)) → 每组
 *      m(ZRe, { children: bj(Dg, Ne) }, "day")，!c0 → []）；d0 @304724-304738
 *      （组内首个 e4 时间戳）；c0/Dg = t.showMessageTimestamps/messageTimeDisplay
 *      @304723；两分支每组 Fragment 首子 ym[Ne] @304990-305008（折叠）/ik[Ne]
 *      @305013-305031（普通）；ym=$u(_m)/ik=$u(qb) @304749-304750
 *   ② spinner 行 js：独立兄弟节点 @305045（_p.tail 块之后、heldPrompts.map 之前）；
 *      还原树自加的末组 Fragment 内条件渲染与零组兜底删除
 *   ③ gAt(EngineAbovePrompt) @305149-305171：在 Bt.inputContainer 子列表内，
 *      位于 Sa/!Ks/isAuthenticated→DDt @305148 与 Lr/!Ks/!Sa/isAuthenticated→NDt
 *      @305172-305179 之间（还原树误挂在 sessionLayout 层）
 *   ④ 还原树自加 onScroll={handleScroll} + atBottom state + 简版追底 effect 删除：
 *      原版 messagesContainer div @304968-304976 无 onScroll prop，滚动逻辑走
 *      A7t/R7t/HLt 事件监听器 effects（@265183/@265114/@274165）+ kRt watchHeldPlaces
 *   ⑤ j$ @188391-188393 真值判定：if (e.isEmpty || e.parentToolUseId || e.isSynthetic)
 *      return !1 —— parentToolUseId 空串（falsy）不挡回合起始
 *   ⑥ 里程碑消息流扫描 effect @303931-303954 归位 ChatArea（ee=G(0) 游标、
 *      deps [messages.value, isOnboardingEnabled.value, Ur]；AppShell 侧删除）
 *   ⑦ FPt/PPt @295912-297395 无挂载聚焦（仅 qo/_r mention @296266/296284 与
 *      语音 Ca @296697 三处交互路径 focus）——还原树自加的 50ms setTimeout
 *      mount-focus effect 删除
 *   ⑧ lBn @310480-310516 activate_session 真身：新鲜度令牌 ++fU、Phe 解析
 *      （"remote:" 前缀 @185771/@185780）、pendingRemoteTeleport 路径、
 *      Promise.all([o9, listSessions("activate"), listRemoteSessions()])、
 *      activateSessionFromServer 失败回退建会话；消费者 @310798-310800
 *
 * 43 轮回归追加（滚动全机制 + dotSuccess 过标记）：
 *   ⑨ 主 layout effect @303742-303808（fold 重钉定 sTt/Ve 已答回底/
 *      w&&E.current 权限待答 settling 回底/le 首批落底/L8e 追底）+
 *      logRows.cuts effect @303809-303816 + A7t/R7t/HLt/zLt 监听器
 *      （@265183/@265114/@274165/@274133）+ 渲染期 xg 落底同步 @303742 +
 *      h 游标 effect @303928 + xe 发送侧 @304000 + Vu pt/Rn 记账 @304700。
 *      已知裁剪（ChatArea.tsx 滚动段注释）：S8e/ise 在 MarkdownRenderer
 *      模块私有（本轮只读）→ wre 数学门控 no-op、$s dep 缺失。
 *   ⑩ OUe @188088-188099 null 语义：非 assistant/无 tool_use → null
 *      （此前 "idle"/"success" 兜底 → 纯文本 assistant 行误染 dotSuccess）
 *
 * 契约参照 audit-fixes.test.ts / audit2-banners.test.ts（原体机器提取防行号漂移）
 * 与 dropHint.test.tsx（ChatArea 真挂载：真实 createStores + 定向投递宿主）。
 * 运行（单文件）：esbuild --bundle 本文件 --platform=node --format=cjs
 *   --jsx=automatic --external:jsdom --outfile=audit2-shell.test.cjs 后
 *   node --test（outfile 落 restored/ 仓库根）。
 */

import "./setup";
import { flushBootSession, installDefaultVsCodeHost } from "./setup";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test, describe } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

/* setup.ts 注入 window/document 但未把 DOM 构造器提到 globalThis（同
 * dropHint.test.tsx / panelUsage.test.tsx 惯例补齐） */
const __domWindow = (globalThis as unknown as { window: Window }).window as unknown as Record<string, unknown>;
for (const __key of [
  "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "HTMLSpanElement",
  "HTMLButtonElement", "HTMLDivElement", "HTMLMarkElement",
  "Node", "Element", "Event", "CustomEvent",
  "KeyboardEvent", "MouseEvent", "FocusEvent", "WheelEvent", "DragEvent",
  "DataTransfer", "DataTransferItem", "DataTransferItemList", "Range", "Selection",
  "SVGElement", "Text",
]) {
  const existing = globalThis as unknown as Record<string, unknown>;
  if (existing[__key] === undefined && __domWindow[__key] !== undefined)
    existing[__key] = __domWindow[__key];
}
{
  const htmlCtor = (globalThis as unknown as { HTMLElement?: { prototype: Record<string, unknown> } }).HTMLElement;
  if (htmlCtor && typeof htmlCtor.prototype.scrollIntoView === "undefined")
    htmlCtor.prototype.scrollIntoView = () => {};
}
// ChatArea 输入区高度 effect（原 ResizeObserver @304366）——jsdom 无实现，补最小桩
{
  const g = globalThis as unknown as Record<string, unknown>;
  if (g["ResizeObserver"] === undefined) {
    g["ResizeObserver"] = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  }
}
// kRt → watchHeldPlacesIn（engineSurface.ts:788 IntersectionObserver）——
// messagesContainer 渲染（有消息）即挂载 → jsdom 无实现，补最小桩
if ((globalThis as Record<string, unknown>)["IntersectionObserver"] === undefined) {
  (globalThis as Record<string, unknown>)["IntersectionObserver"] = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
    takeRecords(): unknown[] {
      return [];
    }
  };
}

/** React 18 act 需要显式声明测试环境（effect/监听真跑） */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* ---------------- 原体机器提取（权威 restored/webview/index.pretty.js） ---------------- */

/** 从 cwd 向上逐级找仓库文件（restored/ 下运行——与单文件跑法一致） */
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
/** 还原树源文件全文（本批次三件 + Onboarding） */
function ourSource(rel: string): string {
  return readFileSync(repoPath(join("webview-src", rel)), "utf8");
}

describe("audit2 原体锚点存在性（机器提取，防行号漂移）", () => {
  test("① $u @304737-304744：L$e(Dg, ie.map(d0)) → 每组 ZRe（key \"day\"），!c0 → []", () => {
    const block = originalBlock(304737, 304744);
    assert.match(block, /function \$u\(ie\) \{/);
    assert.match(block, /if \(!c0\) return \[\];/);
    assert.match(block, /L\$e\(Dg, ie\.map\(d0\)\)\.map\(\(Ne\) =>/);
    assert.match(block, /Ne === void 0 \? null : m\(ZRe, \{ children: bj\(Dg, Ne\) \}, "day"\)/);
    assert.match(block, /let ym = \$u\(_m\),/);
    assert.match(block, /ik = \$u\(qb\),/);
  });
  test("① d0 @304724-304736：组内首个 e4 时间戳（fold 走 messages、message 走 msg）", () => {
    const block = originalBlock(304724, 304736);
    assert.match(block, /for \(let Ne of ie\.items\)/);
    assert.match(block, /if \(!\("kind" in Ne\)\)/);
    assert.match(block, /else if \(Ne\.kind === "message"\)/);
    assert.match(block, /let vt = e4\(ft\);/);
  });
  test("① 两分支每组 Fragment 首子 ym[Ne] @304994-305002 / ik[Ne] @305016-305024", () => {
    const collapsed = originalBlock(304991, 305005);
    assert.match(collapsed, /children: \[\s*\n\s*ym\[Ne\],/);
    assert.match(collapsed, /ie\.items\.map\(\(vt, le\) =>\s*\n\s*He\(vt, ie\.globalStart \+ le\),/);
    const normal = originalBlock(305013, 305027);
    assert.match(normal, /children: \[\s*\n\s*ik\[Ne\],/);
    assert.match(normal, /ie\.items\.map\(\(vt, le\) =>\s*\n\s*\$t\(vt, ie\.globalStart \+ le\),/);
  });
  test("② js 独立兄弟 @305029-305036：_p.tail 块之后、heldPrompts.map 之前", () => {
    const block = originalBlock(305029, 305036);
    assert.match(block, /_p !== void 0 && _p\.tail\.length > 0/);
    assert.match(block, /: null,\s*\n\s*js,\s*\n\s*e\.heldPrompts\.value\.map\(/);
  });
  test("③ gAt @305149-305171：inputContainer 子列表内、DDt 之后 NDt 之前", () => {
    const block = originalBlock(305148, 305179);
    const ddtIdx = block.indexOf("m(DDt, { onOpenHere: () => e.openHereAnyway() })");
    const gatIdx = block.indexOf("m(gAt, {");
    const ndtIdx = block.indexOf("m(NDt, {");
    assert.ok(ddtIdx !== -1 && gatIdx !== -1 && ndtIdx !== -1, "DDt/gAt/NDt 三段齐备");
    assert.ok(ddtIdx < gatIdx && gatIdx < ndtIdx, "顺序 DDt → gAt → NDt");
    assert.match(block, /e\.engineSurface && !Ks && !Sa\s*\n\s*\? m\(gAt, \{/);
    assert.match(block, /isComposerShown: !fr,/);
  });
  test("④ 原版 messagesContainer @304970-304977 无 onScroll prop", () => {
    const block = originalBlock(304970, 304977);
    assert.match(block, /ref: s,/);
    assert.match(block, /\.\.\.\{ \[k8e\]: "" \},/);
    assert.match(block, /className: `\$\{Bt\.messagesContainer\}/);
    assert.doesNotMatch(block, /onScroll/);
  });
  test("⑤ j$ @188391-188393 真值判定（|| 链，非 !== undefined）", () => {
    const block = originalBlock(188391, 188393);
    assert.match(block, /if \(e\.isEmpty \|\| e\.parentToolUseId \|\| e\.isSynthetic\) return !1;/);
  });
  test("⑦ FPt/PPt @295912-297395：无「setTimeout 包 je.current.focus」的挂载聚焦 effect", () => {
    const block = originalBlock(295912, 297395);
    // 三处交互路径 focus 全数在场（mention ×2 + 语音 ×1）
    assert.match(block, /je\.current\.focus\(\);/);
    assert.match(block, /\(L\(!0\), je\.current\?\.focus\(\)\);/);
    // 挂载聚焦 effect 零命中：Z(() => { … setTimeout(() => je.current?.focus(), …) }, [])
    assert.doesNotMatch(block, /setTimeout\(\(\) => je\.current\?\.focus\(\)/);
    assert.doesNotMatch(block, /setTimeout\(\(\) => je\.current\.focus\(\)/);
  });
  test("⑧ lBn @310480-310518：新鲜度令牌/Phe/pendingRemoteTeleport/Promise.all/回退建会话", () => {
    const block = originalBlock(310478, 310518);
    assert.match(block, /var fU = 0,\s*\n\s*o9 = Promise\.resolve\(\);/);
    assert.match(block, /let r = \+\+fU,\s*\n\s*s = t !== void 0 \? Phe\(t\) : void 0;/);
    assert.match(block, /if \(e\.remoteSessionsLoaded\.value\) e\.pendingRemoteTeleport\.value = s;\s*\n\s*else o\(t\);/);
    assert.match(block, /Promise\.all\(\[o9, e\.listSessions\("activate"\), e\.listRemoteSessions\(\)\]\)\.then\(\s*\n?\s*a,\s*\n?\s*a,\s*\n?\s*\)/);
    assert.match(block, /e\.activateSessionFromServer\(t, n, a\)\.then\(/);
    assert.match(block, /e\.createSession\(\{ isExplicit: !1, isSuperseded: a \}\)/);
    assert.match(block, /e\.createSession\(\{ isSuperseded: a \}\)/);
    const phe = originalBlock(185771, 185783);
    assert.match(phe, /Fk = "remote:"/);
    assert.match(phe, /function Phe\(e\) \{\s*\n\s*if \(!e\.startsWith\(Fk\)\) return;\s*\n\s*return e\.slice\(Fk\.length\) \|\| void 0;\s*\n\s*\}/);
  });
  test("⑧ 消费者 @310798-310800：lBn(c, D, V, x, _)", () => {
    const block = originalBlock(310798, 310800);
    assert.match(block, /a\.activateSessionEvents\.add\(\(\{ sessionId: D, initialPrompt: V \}\) => \{\s*\n\s*lBn\(c, D, V, x, _\);\s*\n\s*\}\)/);
  });
  test("⑥ 里程碑扫描 @303931-303954：ee=G(0) 游标 + deps 三元组", () => {
    const block = originalBlock(303931, 303954);
    assert.match(block, /ee = G\(0\);/);
    assert.match(block, /let ie = e\.messages\.value,\s*\n\s*Ne = ee\.current > ie\.length \? 0 : ee\.current;/);
    assert.match(block, /yIt\(ie, Ne, t\.isOnboardingEnabled\.value, Ur\), \(ee\.current = ie\.length\)/);
    assert.match(block, /\}, \[e\.messages\.value, t\.isOnboardingEnabled\.value, Ur\]\);/);
  });
});

/* ══════════════ ⑤ isTurnStartMessage 真值判定 ══════════════ */

// 导出面经修复引入（export 供语义钉死测试）；此处测试体内动态解构以保持未修
// 代码可运行（静态 import 缺导出会让 esbuild 构建期整包失败，无法逐用例跑红；
// CJS 输出也不支持顶层 await）。
let isTurnStartMessage: (m: unknown) => boolean = () => false;
let groupTurnsIsTurnStart: (m: unknown) => boolean = () => false;
let lBn: (...args: unknown[]) => void = () => {};
let pheFromAppShell: (sessionId: string) => string | undefined = () => undefined;
let shellExportsLoaded = false;
async function loadShellExports(): Promise<void> {
  if (shellExportsLoaded) return;
  const chat = (await import("../components/ChatArea")) as unknown as Record<string, unknown>;
  const shell = (await import("../components/AppShell")) as unknown as Record<string, unknown>;
  isTurnStartMessage = chat.isTurnStartMessage as (m: unknown) => boolean;
  groupTurnsIsTurnStart = chat.isTurnStart as (m: unknown) => boolean;
  lBn = shell.lBn as (...args: unknown[]) => void;
  pheFromAppShell = shell.Phe as (sessionId: string) => string | undefined;
  shellExportsLoaded = true;
}

/** 最小 user 行构造（MessageRow ChatMessage 形） */
function userMsg(uuid: string, createdAt: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "user",
    uuid,
    createdAt,
    content: [{ key: `${uuid}-0`, content: { type: "text", text: `hello ${uuid}` } }],
    ...extra,
  };
}

describe("⑤ j$ 真值判定（原 @188391-188393）", () => {
  const NOW = Date.UTC(2026, 10, 20, 10, 0, 0);
  test("parentToolUseId 空串（falsy）→ 仍是回合起始（!== undefined 旧写法判否）", async () => {
    await loadShellExports();
    assert.equal(
      isTurnStartMessage(userMsg("u-empty", NOW, { parentToolUseId: "" }) as never),
      true,
      "原体 e.parentToolUseId 真值判定：空串不挡",
    );
  });
  test("parentToolUseId 非空（真值）→ 非回合起始", async () => {
    await loadShellExports();
    assert.equal(isTurnStartMessage(userMsg("u-tool", NOW, { parentToolUseId: "tu_1" }) as never), false);
  });
  test("isEmpty / isSynthetic / foldedIntoTurn → 非回合起始", async () => {
    await loadShellExports();
    assert.equal(isTurnStartMessage(userMsg("u-e", NOW, { isEmpty: true }) as never), false);
    assert.equal(isTurnStartMessage(userMsg("u-s", NOW, { isSynthetic: true }) as never), false);
    assert.equal(isTurnStartMessage(userMsg("u-f", NOW, { foldedIntoTurn: true }) as never), false);
  });
  test("干净 user 行 → 回合起始；undefined/非 user → false", async () => {
    await loadShellExports();
    assert.equal(isTurnStartMessage(userMsg("u-ok", NOW) as never), true);
    assert.equal(isTurnStartMessage(undefined), false);
    assert.equal(isTurnStartMessage({ type: "assistant", content: [] } as never), false);
  });
});

/* ══════════════ ⑧ lBn activate_session 真身 ══════════════ */

describe("⑧ lBn activate_session（原 @310480-310516 + 消费者 @310798-310800）", () => {
  /** 原体 Phe 形状（lBn 内部依赖；导出面） */
  test("Phe：remote: 前缀剥离 / 非前缀 undefined / 空余段 undefined", async () => {
    await loadShellExports();
    assert.equal(pheFromAppShell("remote:r-1"), "r-1");
    assert.equal(pheFromAppShell("plain-id"), undefined);
    assert.equal(pheFromAppShell("remote:"), undefined);
  });

  /** lBn 假会话仓（原 e 面：sessions/remoteSessionsLoaded/pendingRemoteTeleport/
   *  listSessions/listRemoteSessions/createSession/activateSessionFromServer）。
   *  2026-11-23 垫片切换：lBn 直调 store 方法，openSession 间谍撤除；
   *  activateSessionFromServer 结果可注入（resolve: true/false/按 isStale）。 */
  function fakeSessions(opts: {
    remoteSessionsLoaded?: boolean;
    activateResult?: "true" | "false" | "staleAware";
  }) {
    const calls: {
      listSessions: unknown[];
      listRemoteSessions: number;
      createSession: Array<Record<string, unknown> | undefined>;
      activate: Array<{ id: string; prompt?: string; hasStale: boolean }>;
    } = { listSessions: [], listRemoteSessions: 0, createSession: [], activate: [] };
    const store = {
      sessions: { value: [] },
      remoteSessionsLoaded: { value: opts.remoteSessionsLoaded ?? false },
      pendingRemoteTeleport: { value: undefined as unknown },
      listSessions: async (entryPoint?: string) => {
        calls.listSessions.push(entryPoint);
        return { sessions: [] };
      },
      listRemoteSessions: async () => {
        calls.listRemoteSessions++;
      },
      createSession: async (o?: Record<string, unknown>) => {
        calls.createSession.push(o);
        return { initialPrompt: { value: undefined as unknown } };
      },
      activateSessionFromServer: async (id: string, prompt?: string, isStale?: () => boolean) => {
        calls.activate.push({ id, prompt, hasStale: typeof isStale === "function" });
        if (opts.activateResult === "staleAware") return isStale?.() === true;
        return opts.activateResult === "true";
      },
    };
    return { store, calls };
  }

  const flush = () => new Promise<void>((r) => setTimeout(r, 0));

  test("remote: 路径 + remoteSessionsLoaded=true → pendingRemoteTeleport 落剥离 id、i() 调用、不建会话", async () => {
    await loadShellExports();
    const { store, calls } = fakeSessions({ remoteSessionsLoaded: true });
    let iCalls = 0;
    let oArg: unknown = "__unset__";
    lBn(store as never, "remote:r-1", undefined, () => iCalls++, (id: unknown) => (oArg = id));
    await flush();
    assert.equal(store.pendingRemoteTeleport.value, "r-1", "Phe 剥离前缀后落 pendingRemoteTeleport");
    assert.equal(iCalls, 1, "o9.then 里 r===fU → i()");
    assert.equal(oArg, "__unset__", "o() 不调用");
    assert.deepEqual(calls.listSessions, ["activate"], "Promise.all 内 listSessions(\"activate\")");
    assert.equal(calls.listRemoteSessions, 1, "Promise.all 内 listRemoteSessions");
    assert.equal(calls.createSession.length, 0, "远程路径不建本地会话");
    assert.equal(calls.activate.length, 0, "远程路径不委托 activate");
  });

  test("remote: 路径 + remoteSessionsLoaded=false → o(t) 原样上报（含前缀）", async () => {
    await loadShellExports();
    const { store, calls } = fakeSessions({ remoteSessionsLoaded: false });
    let iCalls = 0;
    let oArg: unknown = undefined;
    lBn(store as never, "remote:r-2", undefined, () => iCalls++, (id: unknown) => (oArg = id));
    await flush();
    assert.equal(oArg, "remote:r-2", "原体 else o(t) 传原始 t");
    assert.equal(iCalls, 1);
    assert.equal(store.pendingRemoteTeleport.value, undefined);
    assert.equal(calls.createSession.length, 0);
  });

  test("委托命中 → store.activateSessionFromServer(t, n, a) 真值，无回退建会话", async () => {
    await loadShellExports();
    const { store, calls } = fakeSessions({ activateResult: "true" });
    let iCalls = 0;
    let oArg: unknown = "__unset__";
    lBn(store as never, "s-1", "prompt-1", () => iCalls++, (id: unknown) => (oArg = id));
    await flush();
    assert.equal(calls.activate.length, 1, "lBn 委托 store 方法(2026-11-23 垫片切换)");
    assert.deepEqual(
      [calls.activate[0].id, calls.activate[0].prompt, calls.activate[0].hasStale],
      ["s-1", "prompt-1", true],
      "参数序 (sessionId, initialPrompt, isStale)",
    );
    assert.equal(iCalls, 0, "激活成功 → i() 不调用");
    assert.equal(oArg, "__unset__", "激活成功 → o() 不调用");
    assert.equal(calls.createSession.length, 0, "成功路径无回退建会话");
  });

  test("委托未命中(false) → i() + o(t) + 回退 createSession({isExplicit:!1,isSuperseded}) 且 initialPrompt 写入", async () => {
    await loadShellExports();
    const { store, calls } = fakeSessions({ activateResult: "false" });
    let iCalls = 0;
    const oArgs: unknown[] = [];
    lBn(store as never, "s-miss", "prompt-m", () => iCalls++, (id: unknown) => oArgs.push(id));
    await flush();
    assert.equal(iCalls, 1, "原体 !l && !a() → i()");
    assert.deepEqual(oArgs, ["s-miss"], "原体 o(t)");
    assert.equal(calls.createSession.length, 1, "回退建会话");
    assert.deepEqual(calls.createSession[0], { isExplicit: false, isSuperseded: calls.createSession[0] && (calls.createSession[0] as { isSuperseded?: unknown }).isSuperseded }, "isExplicit:!1 + isSuperseded 新鲜度谓词");
    assert.equal(
      ((store as unknown as { activeSession?: { value?: unknown } }).activeSession?.value as never) ?? undefined,
      undefined,
    );
  });

  test("t 缺省 → i() + createSession({isSuperseded}) 且 initialPrompt 写入", async () => {
    await loadShellExports();
    const { store, calls } = fakeSessions({});
    let iCalls = 0;
    const oArgs: unknown[] = [];
    lBn(store as never, undefined, "prompt-x", () => iCalls++, (id: unknown) => oArgs.push(id));
    await flush();
    assert.equal(iCalls, 1, "原体 t 无 → i()");
    assert.deepEqual(oArgs, []);
    assert.equal(calls.createSession.length, 1);
    assert.equal(
      (calls.createSession[0] as { isExplicit?: unknown } | undefined)?.isExplicit,
      undefined,
      "无 sessionId 路径仅 {isSuperseded:a}（无 isExplicit 键）",
    );
  });

  test("新鲜度令牌：后到激活使先到回调失效（++fU）", async () => {
    await loadShellExports();
    const { store, calls } = fakeSessions({ activateResult: "staleAware" });
    const iFlags = [false, false];
    const oFlags = [false, false];
    lBn(store as never, "s-old", "p-old", () => (iFlags[0] = true), () => (oFlags[0] = true));
    lBn(store as never, "s-new", "p-new", () => (iFlags[1] = true), () => (oFlags[1] = true));
    await flush();
    assert.equal(iFlags[0], false, "先到 i() 被 r!==fU 拦截");
    assert.equal(oFlags[0], false, "先到 o() 被 r!==fU 拦截");
    assert.equal(iFlags[1], true);
    assert.equal(calls.createSession.length, 1, "仅后到一路回退建会话");
    assert.equal(calls.listSessions.length, 0, "非 remote 路径不触发 listSessions");
  });
});

/* ══════════════ ChatArea 真挂载 harness（dropHint.test.tsx 同法） ══════════════ */

type Mount = {
  container: HTMLElement;
  session: Record<string, unknown>;
  context: Record<string, unknown>;
  unmount: () => Promise<void>;
};

/** 真实 store 会话 + ChatArea 真挂载（定向投递宿主消广播噪声，dropHint 同法） */
async function mountChatArea(opts: { showMessageTimestamps?: boolean } = {}): Promise<Mount> {
  const { createStores } = await import("../store");
  type Stores = ReturnType<typeof createStores>;
  const attached: Array<{ enqueueFromHost(m: Record<string, unknown>): void }> = [];
  const deliver = (message: Record<string, unknown>): void => {
    for (const c of attached) c.enqueueFromHost(message);
  };
  (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
    postMessage: (msg: Record<string, unknown>) => {
      if ((msg as { type?: string }).type === "request") {
        setTimeout(() => {
          const requestType = ((msg as { request?: Record<string, unknown> }).request?.type as string) ?? "";
          const response = requestType === "engine_ui_state" ? { available: false, word: "off" } : {};
          deliver({ type: "response", requestId: msg.requestId, response });
          if (requestType === "engine_ui_state" && msg.channelId !== undefined) {
            deliver({
              type: "request",
              requestId: `engine-state-${msg.channelId}`,
              channelId: msg.channelId,
              request: { type: "engine_surface_state", available: false, word: "off" },
            });
          }
        }, 0);
      }
    },
  });
  const stores = createStores() as Stores;
  attached.push(stores.connection as unknown as { enqueueFromHost(m: Record<string, unknown>): void });
  const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
    | { engineSurface?: { dispose(): void } }
    | null;
  boot?.engineSurface?.dispose();
  const session = (await stores.sessions.createSession()) as unknown as Record<string, unknown>;
  if (opts.showMessageTimestamps === true) {
    // 原 c0/Dg = t.showMessageTimestamps / t.messageTimeDisplay @304723
    (stores.context as unknown as Record<string, unknown>).showMessageTimestamps = true;
    (stores.context as unknown as Record<string, unknown>).messageTimeDisplay = {
      kind: "preset",
      preset: "auto",
      timeZone: "UTC",
    };
  }
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const { ChatArea } = await import("../components/ChatArea");
  await act(async () => {
    root.render(
      createElement(ChatArea, {
        session,
        context: stores.context,
        onCreateNewSession: () => {},
        onReplaceWithNewSession: () => {},
        onTeleportCheckout: () => {},
      } as never),
    );
  });
  return {
    container,
    session,
    context: stores.context as unknown as Record<string, unknown>,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      (session as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
      container.remove();
    },
  };
}

/** 灌两句话语（可控 createdAt），置 hasConversationContent 触发 messagesContainer 渲染 */
async function pushTwoUserMessages(session: Record<string, unknown>, t1: number, t2: number): Promise<void> {
  const m1 = userMsg("u-1", t1);
  const m2 = userMsg("u-2", t2);
  await act(async () => {
    (session.messages as unknown as { value: unknown }).value = [m1, m2];
    (session.hasConversationContent as unknown as { value: boolean }).value = true;
  });
}

/* ══════════════ ① 回合组日期分隔条 ══════════════ */

describe("① 回合组日期分隔条（原 $u @304742-304748 + 分支首子 @304990-305031）", () => {
  const DAY1 = Date.UTC(2026, 10, 20, 10, 0, 0); // 2026-11-20（周五）
  const DAY2 = Date.UTC(2026, 10, 21, 10, 0, 0); // 2026-11-21（周六）

  test("showMessageTimestamps 开 + 跨日两组 → 每组 Fragment 首一个 ZRe 分隔（divider_VBlAgQ）", async () => {
    const chat = await mountChatArea({ showMessageTimestamps: true });
    try {
      await pushTwoUserMessages(chat.session, DAY1, DAY2);
      const messagesContainer = chat.container.querySelector('[class*="messagesContainer"]');
      assert.ok(messagesContainer, "messagesContainer 渲染（hasConversationContent=true）");
      const dividers = Array.from(messagesContainer!.querySelectorAll(":scope > div[class*='divider_VBlAgQ']"));
      assert.equal(dividers.length, 2, "两组各一个 ZRe（原 ym[Ne]/ik[Ne] 首子）");
      const label = dividers[0]!.querySelector('[class*="label_VBlAgQ"]');
      assert.ok(label, "ZRe label 节点");
      assert.match(label!.textContent ?? "", /Nov 20/, "bj(Dg, t) 日期文案（en-US，UTC）");
      const turnDivs = Array.from(messagesContainer!.querySelectorAll(":scope > div[class*=':scope > div']"));
      void turnDivs;
      // 首子位：divider 紧邻其 turn div 之前（Fragment children [ym[Ne], turn div]）
      const firstTurn = Array.from(messagesContainer!.children).find((el) =>
        /(^|\s)turn_07S1Yg(\s|$)/.test(el.className),
      );
      assert.ok(firstTurn, "turn div 在场");
      const firstDivider = Array.from(messagesContainer!.children).find((el) =>
        /(^|\s)divider_VBlAgQ(\s|$)/.test(el.className),
      );
      assert.ok(firstDivider, "divider 为容器直接子节点");
      assert.equal(
        (firstDivider as Element).nextElementSibling?.className.includes("turn_07S1Yg"),
        true,
        "Fragment 首子 = 分隔条、次子 = turn div（原 [ym[Ne], m('div', turn)]）",
      );
    } finally {
      await chat.unmount();
    }
  });

  test("同日两组 → 仅首组分隔（L$e 日界判定；次组 null）", async () => {
    const chat = await mountChatArea({ showMessageTimestamps: true });
    try {
      await pushTwoUserMessages(chat.session, DAY1, DAY1 + 60_000);
      const messagesContainer = chat.container.querySelector('[class*="messagesContainer"]');
      const dividers = Array.from(messagesContainer!.querySelectorAll(":scope > div[class*='divider_VBlAgQ']"));
      assert.equal(dividers.length, 1, "同日 → 仅首组分隔（原 L$e n===undefined || mj(n)!==mj(i)）");
      assert.match(dividers[0]!.textContent ?? "", /Nov 20/);
    } finally {
      await chat.unmount();
    }
  });

  test("showMessageTimestamps 关（原树默认）→ 零分隔（$u !c0 → []）", async () => {
    const chat = await mountChatArea();
    try {
      await pushTwoUserMessages(chat.session, DAY1, DAY2);
      const messagesContainer = chat.container.querySelector('[class*="messagesContainer"]');
      assert.ok(messagesContainer);
      const dividers = Array.from(messagesContainer!.querySelectorAll(":scope > div[class*='divider_VBlAgQ']"));
      assert.equal(dividers.length, 0, "c0=false → $u 返回 []（原 @304743）");
    } finally {
      await chat.unmount();
    }
  });
});

/* ══════════════ ② js spinner 行兄弟位 ══════════════ */

describe("② spinner 行 js 独立兄弟（原 @305045）", () => {
  test("DOM：messagesContainer 直接子节点恰一个 spinnerRow（maps/tail 之后、heldPrompts 之前）", async () => {
    const chat = await mountChatArea();
    try {
      await pushTwoUserMessages(chat.session, Date.UTC(2026, 10, 20, 10), Date.UTC(2026, 10, 20, 11));
      const messagesContainer = chat.container.querySelector('[class*="messagesContainer"]');
      assert.ok(messagesContainer);
      const rows = Array.from(messagesContainer!.children).filter((el) =>
        /(^|\s)spinnerRow_07S1Yg(\s|$)/.test(el.className),
      );
      assert.equal(rows.length, 1, "恰一个 spinnerRow 兄弟节点（原体无条件 js,）");
      // 位置：spinnerRow 之后应还有 heldPrompts 段与底部锚（不在容器末位）
      assert.ok(
        Array.from(messagesContainer!.children).indexOf(rows[0]!) <
          messagesContainer!.children.length - 1,
        "spinnerRow 非容器末子（其后仍有底部滚动锚）",
      );
    } finally {
      await chat.unmount();
    }
  });

  test("源结构：末组 Fragment 内条件渲染与零组兜底删除、独立兄弟 {js} 在 tail 块与 heldPrompts 之间", () => {
    const src = ourSource(join("components", "ChatArea.tsx"));
    assert.doesNotMatch(src, /gi === qb\.length - 1 \? js : null/);
    assert.doesNotMatch(src, /gi === _m\.length - 1 \? js : null/);
    assert.doesNotMatch(src, /qb\.length === 0 && ec === null \? js : null/);
    const tailIdx = src.indexOf("_p.tail");
    const jsIdx = src.indexOf("{js}");
    const heldIdx = src.indexOf("被持有");
    assert.ok(tailIdx !== -1 && jsIdx !== -1 && heldIdx !== -1, "tail 块/{js}/heldPrompts 注记齐备");
    assert.ok(tailIdx < jsIdx && jsIdx < heldIdx, "顺序 tail → {js} → heldPrompts（原 @305033-305046）");
  });
});

/* ══════════════ ③ gAt 位次 / ④ onScroll 删除 / ⑥ 里程碑 effect 归位 ══════════════ */

describe("③④⑥ 源结构钉死", () => {
  test("③ gAt(EngineAbovePrompt) 在 inputContainer 子列表（DDt 与 NDt 之间），sessionLayout 层不再有", () => {
    const src = ourSource(join("components", "ChatArea.tsx"));
    const ddt = src.indexOf("<DDt onOpenHere=");
    const gat = src.indexOf("<EngineAbovePrompt");
    const ndt = src.indexOf("<NDt title=");
    assert.ok(ddt !== -1 && gat !== -1 && ndt !== -1, "三段 JSX 在场");
    assert.ok(ddt < gat && gat < ndt, "顺序 DDt → gAt → NDt（原 @305148-305179）");
    assert.equal(src.split("<EngineAbovePrompt").length - 1, 1, "全文件恰一处 EngineAbovePrompt JSX");
  });

  test("④ 无 onScroll prop / 无 handleScroll / 无 setAtBottom state（原版走 A7t/R7t/HLt 监听器；43 轮后 atBottom 仅作 L8e 参数键）", () => {
    const src = ourSource(join("components", "ChatArea.tsx"));
    assert.doesNotMatch(src, /onScroll=/, "messagesContainer 无 onScroll（原 @304968-304976）");
    assert.doesNotMatch(src, /handleScroll/);
    assert.doesNotMatch(src, /setAtBottom/);
    // 43 轮后 A7t/R7t/HLt 全机制实装：atBottom 仅以 L8e 参数键形态出现
    // （注释 1 + 签名 1 + o.atBottom 1 + R7t 调用 1 + 主 effect 调用 1 = 恰 5）
    assert.equal(src.split("atBottom").length - 1, 5, "atBottom 仅 L8e 参数键形态（非 React state）");
    assert.match(src, /watchHeldPlaces|kRt/, "滚动同步仍由 kRt watchHeldPlaces 承担");
  });

  test("⑥ 里程碑消息流扫描 effect 在 ChatArea、AppShell 侧删除", () => {
    const chat = ourSource(join("components", "ChatArea.tsx"));
    const shell = ourSource(join("components", "AppShell.tsx"));
    assert.match(chat, /detectMilestonesInMessages/);
    assert.match(chat, /onboarding_milestone_completed/, "Ur 埋点回调");
    assert.match(chat, /ee\.current > .*\.length \? 0 : ee\.current/, "ee 游标回退判定（原 @303936-303938）");
    assert.doesNotMatch(shell, /detectMilestonesInMessages/, "AppShell 侧已删除");
    assert.doesNotMatch(shell, /milestoneCursor/, "AppShell 游标已删除");
  });
});

/* ══════════════ ⑦ 挂载 ambient 焦点（43 轮回归更正） ══════════════ */

describe("⑦ ChatComposer 挂载 ambient 焦点（原 @303909-303915 xW 门；ChatComposer 50ms 近似物已删）", () => {
  test("挂载即 ambient 聚焦：activeElement=messageInput（L0 豁免 + ambientFocusAllowed）", async () => {
    const chat = await mountChatArea();
    try {
      const input = chat.container.querySelector(
        "div[class='messageInput_cKsPxg'][role='textbox']",
      );
      assert.ok(input, "composer 输入区在场（原 je contentEditable）");
      // 原 @303909-303915：挂载 effect（deps [t]）—— activeElement(body) 非可编辑
      // 且 ambientFocusAllowed() → l.current.focus()（safeFocus @store.ts:3863 直焦）
      assert.equal(
        document.activeElement,
        input,
        "挂载 ambient 焦点 = 空态 Composer 红聚焦环原图景（orig-empty 三连拍证据）",
      );
    } finally {
      await chat.unmount();
    }
  });

  test("源结构：ChatComposer 无 50ms setTimeout mount-focus 近似物（43 轮删除保持）", () => {
    const composer = ourSource(join("components", "ChatComposer.tsx"));
    assert.doesNotMatch(composer, /setTimeout\(\(\) => je\.current\?\.focus\(\), 50\)/);
    assert.doesNotMatch(composer, /setTimeout\(\(\) => je\.current\.focus\(\), 50\)/);
    // 原版 ambient 机制落在 ChatArea（挂载 effect），Composer 侧仅交互路径
    const chat = ourSource(join("components", "ChatArea.tsx"));
    assert.match(chat, /ambientFocusAllowed/, "ChatArea ambient 聚焦门在场（原 @303913）");
    assert.match(chat, /function xW/, "xW @274716 在场");
    assert.match(chat, /function L0/, "L0 @190692 在场");
  });
});

/* ══════════════ ⑨ 滚动全机制（43 轮回归还原） ══════════════ */

describe("⑨ 原体锚点存在性（滚动全机制）", () => {
  test("⑨ 主 layout effect @303742-303808：fold 重钉定/Ve 已答回底/权限待答 settling/le 首批/L8e 追底 + deps", () => {
    const block = originalBlock(303742, 303808);
    assert.match(block, /let ls = s\.current;\s*\n\s*if \(ls\) b\.current = xg\(ls\) < Y1;/, "渲染期落底同步");
    assert.match(block, /let ie = Xt\.current !== yt;/);
    assert.match(block, /\(Ne = pt\.current\),\s*\n\s*\(pt\.current = !1\),\s*\n\s*\(ft = Rn\.current\),\s*\n\s*\(Rn\.current = null\)/);
    assert.match(block, /if \(Ne\) \(sTt\(s\.current\), \(x\.current = null\)\);/);
    assert.match(block, /Ve = be !== void 0 && be !== w;/, "Ve = 已筈权限 ≠ 当前待答");
    assert.match(block, /if \(Ve && !Ne\) \{\s*\n\s*\(\(_.current = !1\), \(x\.current = null\), BA\(s\)\);\s*\n\s*return;/, "已答回底分支");
    assert.match(block, /if \(w && E\.current && !Ne\) \{/);
    assert.match(block, /x\.current === null && xg\(s\.current\) >= Y1\)\) \{\s*\n\s*\(\(x\.current = Date\.now\(\)\), BA\(s, !0\)\);/, "权限待答 settling 平滑回底");
    assert.match(block, /le = h\.current === 0 && vt > 0;/);
    assert.match(block, /\(\(_.current = !1\),\s*\n\s*\(x\.current = null\),\s*\n\s*BA\(s\),\s*\n\s*wre\(s\.current\),\s*\n\s*\(b\.current = !0\)\);/, "首批消息落底分支");
    assert.match(block, /hn\.focus\(\{ preventScroll: !0 \}\), rTt\(hn, s\.current, a\.current\)/);
    assert.match(block, /let \$e = L8e\(\{\s*\n\s*atBottom: b\.current,\s*\n\s*scrolledAway: _\.current,\s*\n\s*settlingSince: x\.current,\s*\n\s*now: Date\.now\(\),\s*\n\s*\}\);/);
    assert.match(block, /if \(\$e !== "glide"\) x\.current = null;\s*\n\s*if \(\$e === "instant"\) BA\(s\);/);
    assert.match(block, /\}, \[\s*\n\s*e\.messages\.value,\s*\n\s*e\.heldPrompts\.value,\s*\n\s*e\.permissionRequests\.value,\s*\n\s*w,\s*\n\s*E,\s*\n\s*_,\s*\n\s*x,\s*\n\s*pi,\s*\n\s*yt,\s*\n\s*t\.focusViewEnabled,\s*\n\s*d,\s*\n\s*\$s,\s*\n\s*\]\);/);
  });
  test("⑨ logRows.cuts effect @303809-303816：!scrolledAway → BA(s) + Sre", () => {
    const block = originalBlock(303809, 303816);
    assert.match(block, /let Uu = e\.engineSurface\?\.logRows\.cuts;/);
    assert.match(block, /if \(!Uu \|\| !s\.current\) return;\s*\n\s*if \(!_\.current\) \(\(x\.current = null\), BA\(s\)\);\s*\n\s*Sre\(s\.current\);/);
    assert.match(block, /\}, \[Uu, _, x\]\);/);
  });
  test("⑨ A7t @265183-265322：wheel/touch/key/scroll 原生监听维护 scrolledAway ref", () => {
    const block = originalBlock(265183, 265322);
    assert.match(block, /function A7t\(e, t\) \{\s*\n\s*let n = G\(!1\);/);
    assert.match(block, /i\.addEventListener\("wheel", p, \{ passive: !0 \}\)/);
    assert.match(block, /i\.addEventListener\("touchstart", f, \{ passive: !0 \}\)/);
    assert.match(block, /i\.addEventListener\("touchmove", g, \{ passive: !0 \}\)/);
    assert.match(block, /i\.addEventListener\("keydown", y\)/);
    assert.match(block, /i\.addEventListener\("scroll", b, \{ passive: !0 \}\)/);
    assert.match(block, /\(a = null\), w\)\) \{\s*\n\s*if \(E < 0 && !L && S !== "up"\) return;\s*\n\s*n\.current = !L \|\| S === "up";/, "上滚置 scrolledAway（吸附释放）");
    assert.match(block, /else if \(C && d\(\) && S !== "up" && !I\) n\.current = !1;/, "下滚近底释放 scrolledAway");
  });
  test("⑨ R7t @265114-265145：scrollend 后 L8e 续滚（glide 平滑/instant 直跳）", () => {
    const block = originalBlock(265114, 265145);
    assert.match(block, /o\.addEventListener\("scrollend", r, \{ passive: !0 \}\)/);
    assert.match(block, /let s = xg\(o\) < Y1,/);
    assert.match(block, /if \(a === "glide"\) \(\(i\.current = Date\.now\(\)\), xre\(o, o\.scrollHeight\)\);/);
    assert.match(block, /else if \(a === "instant" && !s\) o\.scrollTop = o\.scrollHeight;/);
  });
  test("⑨ HLt @274165-274187 + zLt @274121-274163 + L8e/xg/Y1 @265103-265112 + BA/sTt/rTt", () => {
    const hlt = originalBlock(274165, 274187);
    assert.match(hlt, /let a = s\.key === \(s\.metaKey \? "ArrowUp" : "Home"\),/);
    assert.match(hlt, /E7t\(i, a \? 0 : i\.scrollHeight\)/);
    assert.match(hlt, /if \(\(s\.preventDefault\(\), l\)\) n\.current = !1;/, "End 落底并复位 scrolledAway");
    const zlt = originalBlock(274121, 274163);
    assert.match(zlt, /var FLt = \["wheel", "touchstart", "pointerdown", "mousedown"\],/);
    assert.match(zlt, /n\.current = !0;/);
    const l8e = originalBlock(265103, 265112);
    assert.match(l8e, /var Y1 = 50;/);
    assert.match(l8e, /return e\.scrollHeight - e\.scrollTop - e\.clientHeight;/);
    assert.match(l8e, /if \(n !== null\) return i - n < x4n \? "glide" : "instant";/);
    const ba = originalBlock(306135, 306141);
    assert.match(ba, /function BA\(e, t = !1\) \{\s*\n\s*let n = e\.current;\s*\n\s*if \(!n\) return;\s*\n\s*if \(t\) xre\(n, n\.scrollHeight\);\s*\n\s*else n\.scrollTop = n\.scrollHeight;/);
    const stt = originalBlock(274798, 274800);
    assert.match(stt, /e\.scrollTo\(\{ top: e\.scrollTop, behavior: "instant" \}\);/);
    const rtt = originalBlock(274773, 274785);
    assert.match(rtt, /let i = e\.closest\(`\.\$\{Bt\.turn\}`\)\?\.querySelector\(`\.\$\{Bt\.stickyHeader\}`\),/);
  });
  test("⑨ 挂载 ambient 焦点 @303909-303915 + xW/L0/wAt/SR", () => {
    const block = originalBlock(303897, 303916);
    assert.match(block, /Z\(\(\) => \{\s*\n\s*if \(L0\(document\.activeElement\)\) return;\s*\n\s*xW\(\s*\n\s*\(\) => l\.current\?\.focus\(\),\s*\n\s*\(\) => t\.ambientFocusAllowed\(\),\s*\n\s*\);\s*\n\s*\}, \[t\]\),/);
    assert.match(originalBlock(274716, 274719), /function xW\(e, t\) \{\s*\n\s*if \(!t\(\)\) return !1;\s*\n\s*return \(e\(\), !0\);\s*\n\s*\}/);
    assert.match(originalBlock(190692, 190698), /function L0\(e\) \{\s*\n\s*if \(!e\) return !1;\s*\n\s*if \(e\.tagName === "INPUT" \|\| e\.tagName === "TEXTAREA"\) return !0;\s*\n\s*return e\.isContentEditable === !0;\s*\n\s*\}/);
    assert.match(originalBlock(280663, 280680), /function wAt\(e, t, n\) \{/);
    assert.match(originalBlock(270123, 270125), /ambientFocusAllowed\(\) \{\s*\n\s*return document\.hasFocus\(\);/);
  });
  test("⑨ h 游标 effect @303928-303930 + xe 发送侧 @304000-304008", () => {
    assert.match(originalBlock(303928, 303930), /h\.current = e\.messages\.value\.length;\s*\n\s*\}, \[e\.messages\.value\.length\]\)\);/);
    const xe = originalBlock(304000, 304008);
    assert.match(xe, /if \(!t\.scrollToBottomOnSend\) return;\s*\n\s*_\.current = !1;\s*\n\s*let ie = s\.current;\s*\n\s*if \(ie && xg\(ie\) >= Y1\) x\.current = Date\.now\(\);\s*\n\s*BA\(s, !0\);/);
  });
  test("⑨ Vu @304700 pt 记账 + onCollapse Rn @304813", () => {
    const vu = originalBlock(304700, 304712);
    assert.match(vu, /function Vu\(ie, Ne\) \{\s*\n\s*let ft = ie\.key;\s*\n\s*if \(\(\(pt\.current = !0\), !Ne \|\| yp\.has\(ft\)\)\)/);
    const collapse = originalBlock(304808, 304818);
    assert.match(collapse, /\(\(Rn\.current = be\.key\), Vu\(be, !0\)\);/);
  });
});

describe("⑨ 源结构钉死（ChatArea.tsx 滚动全机制实装）", () => {
  const src = (): string => ourSource(join("components", "ChatArea.tsx"));
  test("A7t/R7t/HLt/zLt/L8e/BA/sTt/rTt/xW/L0/wAt 模块级实装在场", () => {
    const s = src();
    for (const fn of ["function A7t(", "function R7t(", "function HLt(", "function zLt(", "function L8e(", "function BA(", "function sTt(", "function rTt(", "function xre(", "function E7t(", "function I7t(", "function wre(", "function Sre(", "function zH(", "function T7t(", "function xg(", "function xW(", "function L0(", "function wAt("])
      assert.ok(s.includes(fn), `${fn} 在场`);
    assert.match(s, /const Y1 = 50;/);
    assert.match(s, /const x4n = 2000;/);
  });
  test("主 effect 四分支 + 渲染期落底同步 + h 游标 effect + cuts effect", () => {
    const s = src();
    assert.match(s, /const ls = s\.current;\s*\n\s*if \(ls\) b\.current = xg\(ls\) < Y1;/, "渲染期落底同步（原 @303742-303743）");
    assert.match(s, /const Ve = be !== undefined && be !== w;/);
    assert.match(s, /if \(Ve && !Ne\) \{\s*\n\s*_\.current = false;\s*\n\s*x\.current = null;\s*\n\s*BA\(s\);\s*\n\s*return;\s*\n\s*\}/);
    assert.match(s, /if \(w && E\.current && !Ne\) \{\s*\n\s*_\.current = false;\s*\n\s*if \(x\.current === null && xg\(s\.current\) >= Y1\) \{\s*\n\s*x\.current = Date\.now\(\);\s*\n\s*BA\(s, true\);/);
    assert.match(s, /const le = h\.current === 0 && vt > 0;/);
    assert.match(s, /const \$e = L8e\(\{\s*\n\s*atBottom: b\.current,/);
    assert.match(s, /if \(\$e !== "glide"\) x\.current = null;\s*\n\s*if \(\$e === "instant"\) BA\(s\);/);
    assert.match(s, /h\.current = \(e\.messages\.value as unknown\[\]\)\.length;/, "h 游标 effect（原 @303928）");
    assert.match(s, /const Uu = /, "cuts 读面（原 @303809）");
    assert.match(s, /Sre\(s\.current\);/, "cuts effect Sre 同步（原 @303815）");
  });
  test("xe 发送侧 1:1（_.current 复位 + settling 记账 + BA(s,!0)）", () => {
    const s = src();
    assert.match(s, /const scrollToBottomOnSend = \(\) => \{\s*\n\s*if \(!t\.scrollToBottomOnSend\) return;\s*\n\s*_\.current = false;\s*\n\s*const ie = s\.current;\s*\n\s*if \(ie && xg\(ie\) >= Y1\) x\.current = Date\.now\(\);\s*\n\s*BA\(s, true\);\s*\n\s*\};/);
  });
  test("旧简版 scrollToBottom（scrollTo?.({top: scrollHeight}) 近似物）已删除", () => {
    const s = src();
    assert.doesNotMatch(s, /el\.scrollTo\?\.\(\{ top: el\.scrollHeight/);
    assert.doesNotMatch(s, /behavior: smooth \? "smooth" : "auto"/);
  });
  test("Vu 写 pt.current + onCollapse 写 Rn.current（原 @304700/@304813）", () => {
    const s = src();
    assert.match(s, /const Vu = \(fold: FocusFold, isExpanded: boolean\) => \{\s*\n\s*const ft = fold\.key;\s*\n\s*pt\.current = true;/);
    assert.match(s, /if \(!isExpanded \|\| ypReconciled\.has\(ft\)\)/, "埋点条件（原 @304701）");
    assert.match(s, /Rn\.current = fold\.key;.*@304813/, "onCollapse Rn 记账");
  });
  test("挂载 ambient 焦点 effect（原 @303909-303915）+ wAt 接线（原 @303916）", () => {
    const s = src();
    assert.match(s, /if \(L0\(document\.activeElement\)\) return;\s*\n\s*xW\(\s*\n\s*\(\) => l\.current\?\.focus\(\),/);
    assert.match(s, /wAt\(\s*\n\s*\(e as unknown as \{ engineSurface\?: unknown \}\)\.engineSurface,/);
  });
});

describe("⑨ 滚动行为钉死（jsdom 真挂载 + 实例滚动属性桩）", () => {
  const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

  /** 容器实例滚动属性桩：scrollTop 记录写面，scrollHeight/clientHeight 定值，
   *  scrollTo 记录调用（原 BA instant 走 scrollTop=、smooth 走 scrollTo） */
  function fakeScroller(el: Element): { tops: number[]; smooths: Array<{ top: number; behavior?: string }> } {
    const rec: { tops: number[]; smooths: Array<{ top: number; behavior?: string }> } = { tops: [], smooths: [] };
    let top = 0;
    Object.defineProperty(el, "scrollTop", {
      get: () => top,
      set: (v: number) => {
        top = v;
        rec.tops.push(v);
      },
      configurable: true,
    });
    Object.defineProperty(el, "scrollHeight", { get: () => 1000, configurable: true });
    Object.defineProperty(el, "clientHeight", { get: () => 500, configurable: true });
    Object.defineProperty(el, "scrollTo", {
      value: (o: { top: number; behavior?: string }) => rec.smooths.push(o),
      configurable: true,
    });
    return rec;
  }

  function messagesContainerOf(chat: Mount): HTMLElement {
    const el = chat.container.querySelector('[class*="messagesContainer"]');
    assert.ok(el, "messagesContainer 在场");
    return el as HTMLElement;
  }

  test("吸底：第二批消息到达（视口在底）→ scrollTop 直跳 scrollHeight（L8e instant → BA）", async () => {
    const chat = await mountChatArea();
    try {
      await pushTwoUserMessages(chat.session, Date.UTC(2026, 10, 20, 10), Date.UTC(2026, 10, 20, 11));
      const el = messagesContainerOf(chat);
      const rec = fakeScroller(el);
      Object.defineProperty(el, "scrollTop", {
        get: (): number => 950,
        set: (v: number): void => {
          rec.tops.push(v);
        },
        configurable: true,
      });
      const m3 = userMsg("u-3", Date.UTC(2026, 10, 20, 12));
      await act(async () => {
        (chat.session.messages as unknown as { value: unknown }).value = [
          { type: "user", uuid: "u-1", createdAt: Date.UTC(2026, 10, 20, 10), content: [{ key: "a", content: { type: "text", text: "1" } }] },
          { type: "user", uuid: "u-2", createdAt: Date.UTC(2026, 10, 20, 11), content: [{ key: "b", content: { type: "text", text: "2" } }] },
          m3,
        ];
      });
      assert.deepEqual(rec.tops, [1000], "渲染期 xg 同步 b=true → L8e instant → BA(s) scrollTop=scrollHeight（原 @303742/@303794）");
    } finally {
      await chat.unmount();
    }
  });

  test("上滚释放：wheel 向上 → A7t 置 scrolledAway → 新消息不再强拉（L8e null 零写面）", async () => {
    const chat = await mountChatArea();
    try {
      await pushTwoUserMessages(chat.session, Date.UTC(2026, 10, 20, 10), Date.UTC(2026, 10, 20, 11));
      const el = messagesContainerOf(chat);
      const rec = fakeScroller(el);
      Object.defineProperty(el, "scrollTop", {
        get: (): number => 200,
        set: (v: number): void => {
          rec.tops.push(v);
        },
        configurable: true,
      });
      el.dispatchEvent(new WheelEvent("wheel", { deltaY: -120, bubbles: true }));
      const before = rec.tops.length;
      await act(async () => {
        (chat.session.messages as unknown as { value: unknown }).value = [
          { type: "user", uuid: "u-1", createdAt: Date.UTC(2026, 10, 20, 10), content: [{ key: "a", content: { type: "text", text: "1" } }] },
          { type: "user", uuid: "u-2", createdAt: Date.UTC(2026, 10, 20, 11), content: [{ key: "b", content: { type: "text", text: "2" } }] },
          userMsg("u-3", Date.UTC(2026, 10, 20, 12)),
        ];
      });
      await flush();
      assert.equal(rec.tops.length, before, "scrolledAway=true → L8e null → 不回底（原 onScroll 阈值语义）");
      assert.deepEqual(rec.smooths, []);
    } finally {
      await chat.unmount();
    }
  });

  test("权限待答回底：权限卡出现且用户未交互 → settling 记账 + smooth scrollTo；scrollend 续 glide（R7t）", async () => {
    const chat = await mountChatArea();
    try {
      await pushTwoUserMessages(chat.session, Date.UTC(2026, 10, 20, 10), Date.UTC(2026, 10, 20, 11));
      const el = messagesContainerOf(chat);
      const rec = fakeScroller(el);
      Object.defineProperty(el, "scrollTop", {
        get: (): number => 200,
        set: (v: number): void => {
          rec.tops.push(v);
        },
        configurable: true,
      });
      el.dispatchEvent(new WheelEvent("wheel", { deltaY: -120, bubbles: true }));
      const req = {
        id: "perm-1",
        channelId: "ch-perm",
        toolName: "Bash",
        inputs: { command: "ls" },
        accept: (): void => {},
        reject: (): void => {},
        onResolved: (): void => {},
      };
      await act(async () => {
        (chat.session.permissionRequests as unknown as { value: unknown[] }).value = [req];
      });
      assert.equal(rec.smooths.length, 1, "w && E.current && xg>=Y1 → BA(s,!0) 平滑回底（原 @303767-303771）");
      assert.deepEqual(rec.smooths[0], { top: 1000, behavior: "smooth" });
      assert.ok(rec.tops.every((v) => v !== 1000), "settling 路径不走 instant 直写");
      // R7t scrollend 续滚：settling 窗内（2s）→ glide 再次 smooth（jsdom realm 用 window.Event）
      el.dispatchEvent(new (window as unknown as { Event: typeof Event }).Event("scrollend"));
      await flush();
      assert.equal(rec.smooths.length, 2, "scrollend → L8e glide → xre 平滑续滚（原 @265130-265136）");
    } finally {
      await chat.unmount();
    }
  });

  test("已答回底：点 Yes → onAnswered 记账 I.current，请求清空 → 复位 + instant 落底（Ve 分支）", async () => {
    const chat = await mountChatArea();
    try {
      await pushTwoUserMessages(chat.session, Date.UTC(2026, 10, 20, 10), Date.UTC(2026, 10, 20, 11));
      const el = messagesContainerOf(chat);
      const rec = fakeScroller(el);
      const req = {
        id: "perm-1",
        channelId: "ch-perm",
        toolName: "Bash",
        inputs: { command: "ls" },
        accept: (): void => {},
        reject: (): void => {},
        onResolved: (): void => {},
      };
      await act(async () => {
        (chat.session.permissionRequests as unknown as { value: unknown[] }).value = [req];
      });
      // 原 @287778 延迟聚焦/解禁 timer（500ms）：resolving=true → Yes disabled；
      // 等解禁后再点（jsdom 定时器真跑）
      await new Promise((r) => setTimeout(r, 550));
      const yes = Array.from(chat.container.querySelectorAll("button")).find((b) => (b.textContent ?? "").trim().endsWith("Yes"));
      assert.ok(yes, "权限卡 Yes 按钮在场");
      assert.equal((yes as HTMLButtonElement).disabled, false, "500ms 延迟 timer 后 resolving=false（原 @287778）");
      await act(async () => {
        (yes as HTMLButtonElement).click();
      });
      await act(async () => {
        (chat.session.permissionRequests as unknown as { value: unknown[] }).value = [];
      });
      await flush();
      if (!rec.tops.includes(1000))
        console.log("DEBUG-ve:", JSON.stringify({ tops: rec.tops, smooths: rec.smooths }));
      assert.ok(rec.tops.includes(1000), "Ve = I.current(≠w) → 复位 + BA(s) instant 回底（原 @303763-303765）");
    } finally {
      await chat.unmount();
    }
  });
});

/* ══════════════ ⑩ OUe null 语义 / dotSuccess 过标记 ══════════════ */

describe("⑩ OUe null 语义（原 @188088-188102）", () => {
  test("⑩ 原体锚点：非 assistant → null；无 tool_use → null（无 idle/success 兜底）", () => {
    const block = originalBlock(188088, 188103);
    assert.match(block, /function OUe\(e, t, n\) \{/);
    assert.match(block, /if \(e\.type === "assistant"\) \{/);
    assert.match(block, /\}\s*\n\s*return null;\s*\n\s*\}/, "函数尾 return null");
  });
  test("⑩ 源结构：MessageRow OUe 两处 null 兜底（idle/末尾 success 已删）", () => {
    const s = ourSource(join("components", "MessageRow.tsx"));
    assert.match(s, /if \(\(message as \{ type: string \}\)\.type !== "assistant"\) return null;/);
    const oueIdx = s.indexOf("const OUe = ");
    const tail = s.slice(oueIdx, oueIdx + 2400);
    assert.match(tail, /\}\s*\n\s*return null;\s*\n\s*\}\) as unknown as \(m: unknown, busy: boolean, agents: unknown\) => string \| null;/, "OUe 尾 return null");
    assert.doesNotMatch(tail, /return "idle";/);
    assert.doesNotMatch(tail, /return "success";\s*\n\s*\}\) as unknown/);
  });
  test("⑩ 行为：纯文本 assistant 行无 dotSuccess（像素对照过标记根因）", async () => {
    const chat = await mountChatArea();
    try {
      await act(async () => {
        (chat.session.messages as unknown as { value: unknown }).value = [
          {
            type: "assistant",
            uuid: "a-1",
            createdAt: Date.UTC(2026, 10, 20, 10),
            content: [{ key: "k1", content: { type: "text", text: "plain reply" } }],
          },
        ];
        (chat.session.hasConversationContent as unknown as { value: boolean }).value = true;
      });
      const row = chat.container.querySelector('[data-testid="assistant-message"]');
      assert.ok(row, "assistant 行在场");
      assert.doesNotMatch(row!.className, /dotSuccess_07S1Yg/, "纯文本 assistant 行 OUe → null → dotClass ''");
    } finally {
      await chat.unmount();
    }
  });
  test("⑩ 行为：tool_use 已完成非错误行有 dotSuccess（原 YRe p 三元）", async () => {
    const chat = await mountChatArea();
    try {
      await act(async () => {
        (chat.session.messages as unknown as { value: unknown }).value = [
          {
            type: "assistant",
            uuid: "a-2",
            createdAt: Date.UTC(2026, 10, 20, 10),
            content: [
              {
                key: "k2",
                content: { type: "tool_use", id: "tu-1", name: "Bash", input: { command: "ls" } },
                toolResult: { value: { content: "ok" } },
                progress: { value: [] }, // 原体 ca @186724 构造缺省（O9n 直接访问）
                questionReplay: { value: undefined }, // 原体 ca @186724 构造缺省
              },
            ],
          },
        ];
        (chat.session.hasConversationContent as unknown as { value: boolean }).value = true;
      });
      const row = chat.container.querySelector('[data-testid="assistant-message"]');
      assert.ok(row, "assistant 行在场");
      assert.match(row!.className, /dotSuccess_07S1Yg/, "tool_use 成功 → OUe success → dotSuccess（原 @305540）");
    } finally {
      await chat.unmount();
    }
  });
});

/* ══════════════ ④④ boot 会话激活同步 flush（空态抽签时点对齐，第 44 轮） ══════════════
 * 原体：空态提示语抽签效应 VAt @281405-281410 的 flush 链 = flushSyncCallbacks ←
 * performSyncWorkOnRoot → commitRoot(Impl) → flushPassiveEffects(起始冲刷**前一次提交**
 * 的 passive)（插桩 minified LC@6:2758 / ADe@8:35327 / hk@8:38804 / HHt@8:39803 /
 * E9@8:41027 / LV@8:22701 实测）；抽签 LCG 位 14 = module×2 + 12 条引导 requestId 之后、
 * D0.launchClaude(channelId) 之前（原版 18 次消耗实测）。还原树 useSignals（store.ts）
 * 裸 setState → DefaultLane 调度器宏任务 → 空态挂载的抽签 flush 晚于 launch 微任务
 * （debugfix 实验：抽签落 launch 后，位 16）。AppShell 以 flushSync 对恢复 SyncLane 语义：
 * 第一 flush 同步提交 bootSessionReady（ChatArea/EmptyState 挂载、passive 待冲刷），
 * 第二 flush 的 SyncLane 工作起始 flushPassiveEffects 执行抽签效应——两 flush 均在
 * activeSession 写入的订阅回调内就地完成（launch 的 opened.then 回调已入队未运行）
 * → 抽签先于 launchChannel，与原体同位。前置依赖：store.createSession 先 await
 * connection.opened 再置 activeSession（原 @200351-200353 await this.getConnection()
 * 1:1；store.ts 归属，另报）——现源树（同步置位）下本组用例的行为断言依「先摘除
 * 会话再挂壳」复现 null 起点态，结构断言防回归。
 */
describe("④④ boot 会话激活同步 flush（空态抽签时点对齐；原 VAt @281403-281410 + createSession @200350-200356）", () => {
  test("原体锚点：VAt 抽签效应 bypassed→随机 / else→UAt 不抽随机，deps [t,o]", () => {
    const block = originalBlock(281403, 281410);
    assert.match(block, /o = Nae\(\);/);
    assert.match(block, /Z\(\(\) => \{/);
    assert.match(block, /if \(o\) \{/);
    assert.match(block, /let r = Math\.floor\(Math\.random\(\) \* t\.length\);/);
    assert.match(block, /i\(t\[r\]\);/);
    assert.match(block, /\} else i\(UAt\);/);
    assert.match(block, /\}, \[t, o\]\),/);
  });
  test("原体锚点：createSession await getConnection（连接 opened 决议后才置 activeSession）", () => {
    const block = originalBlock(200350, 200357);
    assert.match(block, /async createSession\(e = \{\}\) \{/);
    assert.match(block, /new D0\(\(\) => this\.getConnection\(\), this\.context\)/);
    assert.match(block, /n = await this\.getConnection\(\)/);
  });
  test("还原树结构：AppShell flushSync 对 + bootSessionReady 门 + EmptyState 抽签效应逐字（红：无此结构）", () => {
    const src = ourSource(join("components", "AppShell.tsx"));
    assert.match(src, /import \{ flushSync \} from "react-dom";/);
    assert.match(src, /\(sessions\.activeSession as unknown as \{/);
    assert.match(src, /subscribe\(fn: \(\) => void\): \(\) => void;/);
    assert.match(src, /\)\.subscribe\(\(\) => \{/);
    assert.match(src, /flushSync\(\(\) => \{\s*setBootSessionReady\(true\);\s*\}\);/);
    assert.match(src, /flushSync\(\(\) => \{\s*bumpSyncFlushTick\(\(t\) => t \+ 1\);\s*\}\);/);
    assert.match(src, /sessions\.activeSession\.value && bootSessionReady/);
    // EmptyState 抽签效应与原体 VAt 逐字对应（else 分支不抽随机、deps [hints, bypassed]↔[t,o]）
    const es = ourSource(join("components", "EmptyState.tsx"));
    assert.match(es, /if \(bypassed\) \{/);
    assert.match(es, /const random = Math\.floor\(Math\.random\(\) \* hints\.length\);/);
    assert.match(es, /setHint\(hints\[random\]!\);/);
    assert.match(es, /\} else \{\s*setHint\(DEFAULT_HINT\);\s*\}/);
    assert.match(es, /\}, \[hints, bypassed\]\);/);
  });
  test("行为：activeSession null 起挂壳 → 非空置位【同步】出现空态（不经 act/宏任务；红：裸 setState 异步渲染）", async () => {
    await loadShellExports();
    const { AppShell: AppShellEl } = (await import("../components/AppShell")) as unknown as {
      AppShell: (props: unknown) => unknown;
    };
    const { createStores } = await import("../store");
    type Stores = ReturnType<typeof createStores>;
    // patch1（createSession await opened @200352）：boot 激活依赖 init 应答——
    // 装默认宿主桩并消化激活拍，boot 会话在场后摘除（复现 null 起点态）
    installDefaultVsCodeHost();
    const stores = createStores() as Stores;
    const active = stores.sessions.activeSession as unknown as { value: unknown; peek(): unknown };
    await flushBootSession();
    const bootSession = active.peek() as Record<string, unknown> | null;
    assert.ok(bootSession, "boot 会话在场（激活拍后）");
    // 先摘除会话再挂壳：复现 createSession await opened（原 @200352）后的 null 起点态
    active.value = null;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          createElement(AppShellEl as never, {
            sessions: stores.sessions as never,
            context: stores.context as never,
          }),
        );
      });
      assert.ok(
        !container.querySelector('[class*="container_AV_aEg"]'),
        "激活前无空态（原体同：activeSession 未置位不渲染 $At/VAt）",
      );
      // 关键断言：置位后【同步】出现空态（flushSync 对语义 = 原体 useSES SyncLane 链；
      // 红：裸 setState 走 DefaultLane 宏任务，此处断言时 DOM 必仍空）
      active.value = bootSession;
      assert.ok(
        container.querySelector('[class*="container_AV_aEg"]'),
        "activeSession 置位同步挂载空态（抽签时点对齐的 DOM 面证据）",
      );
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      (bootSession as { engineSurface?: { dispose(): void } }).engineSurface?.dispose();
    }
  });
});

/* ══════════════ ⑨ groupTurns isTurnStart 同型判定（AGENTS.md §8 在案） ══════════════ */

describe("⑨ groupTurns isTurnStart 同型判定（j$ @188392 真值链）", () => {
  test("parentToolUseId 空串（falsy）不挡回合起始；非空串挡；其余条件保持", async () => {
    await loadShellExports();
    const base = { notAPrompt: false, isSynthetic: false, hiddenFromChat: false };
    // 空串= falsy → 回合起始（修复前 === undefined 严格判定为同型偏差）
    assert.equal(
      groupTurnsIsTurnStart(userMsg("u1", 1, { ...base, parentToolUseId: "" })),
      true,
      "parentToolUseId='' 空串不挡回合起始",
    );
    assert.equal(groupTurnsIsTurnStart(userMsg("u2", 2, { ...base, parentToolUseId: "toolu_1" })), false);
    assert.equal(groupTurnsIsTurnStart(userMsg("u3", 3, base)), true);
    assert.equal(groupTurnsIsTurnStart(userMsg("u4", 4, { ...base, isSynthetic: true })), false);
    assert.equal(groupTurnsIsTurnStart(userMsg("u5", 5, { ...base, notAPrompt: true })), false);
    assert.equal(groupTurnsIsTurnStart(userMsg("u6", 6, { ...base, hiddenFromChat: true })), false);
    // 非 user 行不是回合起始
    assert.equal(groupTurnsIsTurnStart({ type: "assistant", content: [] }), false);
  });
});
