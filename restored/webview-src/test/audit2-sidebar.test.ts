/**
 * audit2-sidebar.test —— audit 批次②侧栏域（main.tsx boot 装配 + SessionListPanel
 * qFt @309619-309937）钉死测试。
 *
 * 修复项与原体锚点（restored/webview/index.pretty.js 行号）：
 *   ① boot 装配 8 props @310596-310610：sessionStates/openSessionIds/
 *      unreadSessionKeys/liveElsewhereSessions/sessionGroupsVersion/activeSessionId
 *      全传 qFt（此前还原只传 {sessions, context}）；值源 = Iue 派生信号面
 *      @178909-178919（Bn 读 connection 信号）→ main.tsx 侧 StoreSignal 镜像 +
 *      ConnSignal 订阅同步
 *   ② forceAdopt @309629-309634：sessionGroupsVersion>0 → listSessionGroups
 *      （还原面 fetchSessionGroups；推送版本化 = 原 case @180241-180242 对应物）
 *   ③ p 派生状态行 @309649-309658：states 中不在本地列 && (title || state!=="idle")
 *      → D0.fromStateInfo @195648（busy/pendingInput/lastModifiedTime=Date.now()/
 *      isExplicit/transcriptOnDisk 写面）→ vq @194753 按 lastModifiedTime 倒序合并
 *   ④ sessionStates 同步 @309660-309694：不在 states 列的行 applyReportedState
 *      ("idle")（D0 @195714：running 或 busy&&!pendingInput → advanceActivityTime）；
 *      在列的行 applyReportedState + 持久化标题采纳（无 persisted title 直写
 *      summary；有 → 记账，记账变化 → listSessions("state_sync") + 2s
 *      "state_sync_retry" 双重试）
 *   ⑤ p.length 双重试 @309713-309721：有派生行 → state_sync + 2s retry
 *   ⑥ liveElsewhere 终端会话 recheck @309695-309711 + sAe @309504-309552：
 *      holder==="terminal" && sameProject && 不在本地列 → check → refresh 时
 *      listSessions("live_elsewhere_sync")
 *   ⑦ unread/openSessionIds 全链 @309916-309919：SessionList 行开态 StatusDot
 *      （resolveOpenState @306671 → openStateAriaTitle "Open in a tab — running"）
 *   ⑧ activeSession=f.find(sessionId===i.value) @309898、onRefresh @309906、
 *      sessionGroups loaded 门控 @309921-309923
 * JFn worktree 输入流保持排除（原体不可达：qFt 作用域 O(!0) 零命中）。
 *
 * 契约参照 audit-fixes.test.ts（真实 createStores + 出站捕获 + jsdom 自带
 * MessageEvent 回注）与 panelUsage.test.tsx（installMockHost：acquireVsCodeApi
 * 桩按 type 自动应答 + engine_ui_state available:false 防引擎空闲滞留）。
 * 运行（单文件）：esbuild --bundle 本文件 --platform=node --format=cjs
 *   --jsx=automatic --external:jsdom --outfile=audit2-sidebar.test.cjs（outfile 落
 *   restored/ 仓库根，--external:jsdom 时从仓库根 node_modules 解析）后 node --test。
 */

import "./setup";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test, describe } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

/* setup.ts 注入 window/document 但未把 DOM 构造器提到 globalThis（同
 * audit2-shell.test.ts / panelUsage.test.tsx 惯例补齐） */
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
// SessionList 行锚定 effect（jsdom 无 ResizeObserver，补最小桩）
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

/** React 18 act 需要显式声明测试环境（effect/监听真跑） */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { createStores, StoreSignal, clearPanelUsageSignals } from "../store";
import type { Stores } from "../store";
import { SessionListPanel } from "../components/SessionListPanel";

/* ── 原体机器提取（权威 restored/webview/index.pretty.js） ─────────────── */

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
/** 还原树源文件全文 */
function ourSource(rel: string): string {
  return readFileSync(repoPath(join("webview-src", rel)), "utf8");
}

/* ── mock 宿主（panelUsage.test.tsx installMockHost 同法） ─────────────── */

type CapturedRequest = { type: string; requestId?: string; channelId?: string; request: Record<string, unknown> };
type RoutedConn = { enqueueFromHost(m: Record<string, unknown>): void };

function installMockHost(
  responders: Record<string, (request: Record<string, unknown>) => unknown> = {},
): {
  outbound: CapturedRequest[];
  push: (message: Record<string, unknown>) => void;
  attach: (conn: unknown) => void;
} {
  const outbound: CapturedRequest[] = [];
  const attached: RoutedConn[] = [];
  const deliver = (message: Record<string, unknown>): void => {
    if (attached.length > 0) for (const c of attached) c.enqueueFromHost(message);
    else
      window.dispatchEvent(
        new ((window as unknown as {
          MessageEvent: new (type: string, init?: { data?: unknown }) => Event;
        }).MessageEvent)("message", { data: { type: "from-extension", message } }),
      );
  };
  (window as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({
    postMessage: (msg: Record<string, unknown>) => {
      if ((msg as { type?: string }).type === "request") {
        outbound.push(msg as unknown as CapturedRequest);
        // 按 request.type 应答；无定制 responder 的请求回通用 {}（boot 链等待中）；
        // engine_ui_state → available:false（防 engineSurface 20s 空闲滞留 node --test）
        setTimeout(() => {
          const requestType = ((msg as { request?: Record<string, unknown> }).request?.type as string) ?? "";
          const respond = responders[requestType];
          const response = respond
            ? respond((msg as { request: Record<string, unknown> }).request)
            : requestType === "engine_ui_state"
              ? { available: false, word: "off" }
              : {};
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
  const push = (message: Record<string, unknown>): void => {
    deliver(message);
  };
  const attach = (conn: unknown): void => {
    attached.push(conn as RoutedConn);
  };
  return { outbound, push, attach };
}

const flushHost = async (): Promise<void> => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
  });
};

/** store + mock 宿主 + boot 引擎面释放（ENGINE_IDLE_TIMEOUT 20s 滞留防护） */
function makeStores(
  responders: Record<string, (request: Record<string, unknown>) => unknown> = {},
): { stores: Stores; outbound: CapturedRequest[]; push: (message: Record<string, unknown>) => void } {
  clearPanelUsageSignals(); // 模块级 tv/UD 跨测试残留清空
  const { outbound, push, attach } = installMockHost(responders);
  // SessionListPanel 在生产中运行于 IS_SESSION_LIST_ONLY=true 的侧栏 webview（main.tsx），
  // 该模式下 boot 不创建空白 chat 会话，故 sessions.sessions 仅含 list_sessions_request 回包。
  const win = window as unknown as { IS_SESSION_LIST_ONLY?: boolean };
  const prevListOnly = win.IS_SESSION_LIST_ONLY;
  win.IS_SESSION_LIST_ONLY = true;
  let stores: Stores;
  try {
    stores = createStores();
  } finally {
    if (prevListOnly === undefined) delete win.IS_SESSION_LIST_ONLY;
    else win.IS_SESSION_LIST_ONLY = prevListOnly;
  }
  attach(stores.connection);
  const boot = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as
    | { engineSurface?: { dispose(): void } }
    | null;
  boot?.engineSurface?.dispose();
  return { stores, outbound, push };
}

/* ── 侧栏信号镜像 + 挂载（main.tsx 侧栏分支装配的测试对应物） ───────────── */

type MirrorProps = {
  sessionStates: StoreSignal<Record<string, unknown>[]>;
  activeSessionId: StoreSignal<string | undefined>;
  openSessionIds: StoreSignal<string[] | undefined>;
  unreadSessionKeys: StoreSignal<string[] | undefined>;
  liveElsewhereSessions: StoreSignal<Record<string, unknown>[] | undefined>;
  sessionGroupsVersion: StoreSignal<number>;
};

function makeMirrors(): MirrorProps {
  return {
    sessionStates: new StoreSignal<Record<string, unknown>[]>([]),
    activeSessionId: new StoreSignal<string | undefined>(undefined),
    openSessionIds: new StoreSignal<string[] | undefined>(undefined),
    unreadSessionKeys: new StoreSignal<string[] | undefined>(undefined),
    liveElsewhereSessions: new StoreSignal<Record<string, unknown>[] | undefined>(undefined),
    sessionGroupsVersion: new StoreSignal<number>(0),
  };
}

/** main.tsx 侧栏分支的桥接对应物：connection 六信号 → StoreSignal 镜像订阅同步
 *  （原 Iue 派生面 @178909-178919；镜像可观察行为 = 推送落值 → 订阅组件重渲）。
 *  返回 unsub 全集（测试收尾防泄漏）。 */
function wireMirrorsToConnection(stores: Stores, mirrors: MirrorProps): Array<() => void> {
  const conn = stores.connection as unknown as {
    sessionStates: { value: Record<string, unknown>[] | undefined; subscribe(fn: () => void): () => void };
    activeSessionId: { value: string | undefined; subscribe(fn: () => void): () => void };
    openSessionIds: { value: string[] | undefined; subscribe(fn: () => void): () => void };
    unreadSessionKeys: { value: string[] | undefined; subscribe(fn: () => void): () => void };
    liveElsewhereSessions: { value: Record<string, unknown>[] | undefined; subscribe(fn: () => void): () => void };
  };
  const sync = () => {
    mirrors.sessionStates.value = conn.sessionStates.value ?? []; // 原 @178909 ?? []
    mirrors.activeSessionId.value = conn.activeSessionId.value;
    mirrors.openSessionIds.value = conn.openSessionIds.value;
    mirrors.unreadSessionKeys.value = conn.unreadSessionKeys.value;
    mirrors.liveElsewhereSessions.value = conn.liveElsewhereSessions.value;
  };
  const offs = [
    conn.sessionStates.subscribe(sync),
    conn.activeSessionId.subscribe(sync),
    conn.openSessionIds.subscribe(sync),
    conn.unreadSessionKeys.subscribe(sync),
    conn.liveElsewhereSessions.subscribe(sync),
  ];
  sync();
  return offs;
}

async function mountPanel(
  stores: Stores,
  mirrors: MirrorProps,
): Promise<{ container: HTMLElement; unmount: () => Promise<void> }> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      createElement(SessionListPanel, {
        sessions: stores.sessions,
        context: stores.context,
        sessionStates: mirrors.sessionStates,
        activeSessionId: mirrors.activeSessionId,
        openSessionIds: mirrors.openSessionIds,
        unreadSessionKeys: mirrors.unreadSessionKeys,
        liveElsewhereSessions: mirrors.liveElsewhereSessions,
        sessionGroupsVersion: mirrors.sessionGroupsVersion,
      }),
    );
  });
  await flushHost();
  return {
    container,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

/** 宿主 list_sessions_request 回包（裸记录，真实形状） */
const SIDEBAR_ROWS = [
  { id: "s1", summary: "S1", lastActivity: 100, isCurrentWorkspace: true },
  { id: "s2", summary: "S2", lastActivity: 200, isCurrentWorkspace: true },
  { id: "s3", summary: "S3", lastActivity: 300, isCurrentWorkspace: true },
];

const baseResponders = (): Record<string, (request: Record<string, unknown>) => unknown> => ({
  get_session_groups: () => ({ groups: [], sectionCollapseState: {} }),
  get_collapsed_panel_sections: () => ({ sections: [] }),
  get_session_list_filter: () => ({}),
});

/* ══════════════ 原体锚点存在性（机器提取，防行号漂移） ══════════════ */

describe("audit2 侧栏原体锚点存在性（机器提取）", () => {
  test("qFt 签名 8 props @309619-309629 + forceAdopt @309630-309634", () => {
    const block = originalBlock(309619, 309634);
    assert.match(block, /function qFt\(\{\s*\n\s*sessions: e,\s*\n\s*context: t,\s*\n\s*sessionStates: n,/);
    assert.match(block, /activeSessionId: i,\s*\n\s*openSessionIds: o,\s*\n\s*unreadSessionKeys: r,/);
    assert.match(block, /liveElsewhereSessions: s,\s*\n\s*sessionGroupsVersion: a,/);
    assert.match(block, /let l = a\.value;/);
    assert.match(block, /if \(l > 0\) e\.listSessionGroups\(\{ forceAdopt: !0 \}\);/);
    assert.match(block, /\}, \[l, e\]\);/);
  });
  test("boot 装配 @310596-310610：qFt 八 props 全传", () => {
    const block = originalBlock(310596, 310611);
    assert.match(block, /m\(qFt, \{/);
    assert.match(block, /sessions: c,\s*\n\s*context: d,\s*\n\s*sessionStates: l\.sessionStates,/);
    assert.match(block, /openSessionIds: l\.openSessionIds,\s*\n\s*unreadSessionKeys: l\.unreadSessionKeys,/);
    assert.match(block, /liveElsewhereSessions: l\.liveElsewhereSessions,\s*\n\s*sessionGroupsVersion: l\.sessionGroupsVersion,\s*\n\s*activeSessionId: l\.activeSessionId,/);
  });
  test("p 派生状态行 @309649-309658：fromStateInfo 过滤 + vq 合并", () => {
    const block = originalBlock(309649, 309658);
    assert.match(block, /p = At\(\(\) => \{\s*\n\s*let wt = new Set\(u\.map\(\(Ot\) => Ot\.sessionId\.value\)\);/);
    assert.match(block, /\.filter\(\(Ot\) => !wt\.has\(Ot\.sessionId\)\)/);
    assert.match(block, /\.filter\(\(Ot\) => Ot\.title \|\| Ot\.state !== "idle"\)/);
    assert.match(block, /D0\.fromStateInfo\(Ot\.sessionId, Ot\.state, Ot\.title, KFn, t\)/);
    assert.match(block, /f = vq\(\[\.\.\.u, \.\.\.p\]\)/);
  });
  test("sessionStates 同步 @309660-309694：idle 补写/applyReportedState/标题采纳/state_sync 双重试", () => {
    const block = originalBlock(309660, 309694);
    assert.match(block, /if \(yi && !Cn\.has\(yi\)\) si\.applyReportedState\("idle", Ot\);/);
    assert.match(block, /yi\.applyReportedState\(si\.state, Ot\),/);
    assert.match(block, /if \(!yi\.hasPersistedTitle\.value\) yi\.summary\.value = si\.title;/);
    assert.match(block, /else if \(b\.current\.get\(si\.sessionId\) !== si\.title\)/);
    assert.match(block, /b\.current\.set\(si\.sessionId, si\.title\), \(wt = !0\)/);
    assert.match(block, /e\.listSessions\("state_sync"\),\s*\n\s*setTimeout\(\(si\) => void si\.listSessions\("state_sync_retry"\), 2000, e\)/);
  });
  test("liveElsewhere recheck @309695-309711 + sAe @309504-309552", () => {
    const block = originalBlock(309695, 309711);
    assert.match(block, /w\.current \?\?= new sAe\(\);/);
    assert.match(block, /let \{ refresh: Cn, recheckInMs: si \} = w\.current\.check\(Ot, Date\.now\(\)\);/);
    assert.match(block, /if \(Cn\) e\.listSessions\("live_elsewhere_sync"\);/);
    assert.match(block, /\$n\.holder === "terminal" && \$n\.sameProject && !wt\.has\(\$n\.sessionId\)/);
    const sae = originalBlock(309504, 309552);
    assert.match(sae, /class sAe \{\s*\n\s*attempts = new Map\(\);\s*\n\s*lastGlobalAt = -1 \/ 0;/);
    assert.match(sae, /if \(l\.count >= 2 \|\| l\.total >= 8\) continue;/);
    assert.match(sae, /return \{ refresh: o, recheckInMs: r \};/);
  });
  test("p.length 双重试 @309713-309723（带 cleanup）", () => {
    const block = originalBlock(309713, 309723);
    assert.match(block, /if \(p\.length > 0\) \{\s*\n\s*e\.listSessions\("state_sync"\);/);
    assert.match(block, /return \(\) => clearTimeout\(wt\);/);
    assert.match(block, /\}, \[p\.length, e\]\)\);/);
  });
  test("unread/openSessionIds 全链 @309896-309932 + SessionList 全 props 面", () => {
    const block = originalBlock(309896, 309932);
    assert.match(block, /activeSession:\s*\n\s*f\.find\(\(wt\) => wt\.sessionId\.value === i\.value\) \?\? null,/);
    assert.match(block, /onOpenInNewWindow:\s*\n\s*t\.host !== "jetbrains" && f\.some\(\(wt\) => wt\.worktree\.value\)\s*\n\s*\? pe\s*\n\s*: void 0,/);
    assert.match(block, /openSessionIds: o\.value,\s*\n\s*unreadSessionKeys: r\.value,\s*\n\s*liveElsewhereSessions: _,/);
    assert.match(block, /onSetSessionUnread: F,/);
    assert.match(block, /sessionGroups: e\.sessionGroupsLoaded\.value\s*\n\s*\? e\.sessionGroups\.value\s*\n\s*: void 0,/);
    assert.match(block, /sectionCollapseState: e\.sessionGroupsLoaded\.value\s*\n\s*\? e\.sessionSectionCollapseState\.value\s*\n\s*: void 0,/);
  });
  test("D0.fromStateInfo @195648-195659 + applyReportedState @195714-195719 + vq @194753", () => {
    const fsi = originalBlock(195648, 195659);
    assert.match(fsi, /static fromStateInfo\(e, t, n, i, o\) \{/);
    assert.match(fsi, /\(r\.sessionId\.value = e\),/);
    assert.match(fsi, /\(r\.transcriptOnDisk = !0\),/);
    assert.match(fsi, /\(r\.summary\.value = n\),/);
    assert.match(fsi, /\(r\.lastModifiedTime\.value = Date\.now\(\)\),/);
    assert.match(fsi, /\(r\.busy\.value = t !== "idle"\),/);
    assert.match(fsi, /\(r\.pendingInput\.value = t === "waiting_input"\),/);
    assert.match(fsi, /\(r\.isExplicit\.value = !0\),/);
    const ars = originalBlock(195714, 195719);
    assert.match(ars, /applyReportedState\(e, t = Date\.now\(\)\) \{\s*\n\s*let n = this\.busy\.value && !this\.pendingInput\.value;/);
    assert.match(ars, /if \(e === "running" \|\| n\) this\.advanceActivityTime\(t\);/);
    assert.match(ars, /\(\(this\.busy\.value = e !== "idle"\),\s*\n\s*\(this\.pendingInput\.value = e === "waiting_input"\)\);/);
    const vq = originalBlock(194753, 194756);
    assert.match(vq, /function vq\(e\) \{\s*\n\s*return \[\.\.\.e\]\.sort\(\s*\n\s*\(t, n\) => n\.lastModifiedTime\.value - t\.lastModifiedTime\.value,/);
  });
  test("F onSetSessionUnread @309764-309768 + pe @309788-309794", () => {
    const block = originalBlock(309764, 309768);
    assert.match(block, /F = ut\(\s*\n\s*\(wt, Ot\) => \{\s*\n\s*for \(let Cn of wt\) e\.setSessionUnread\(Cn, Ot\);\s*\n\s*\},/);
    const pe = originalBlock(309788, 309794);
    assert.match(pe, /let Ot = wt\.worktree\.value\?\.path;/);
    assert.match(pe, /if \(Ot\) t\.openFolderInNewWindow\(Ot\);/);
  });
});

describe("audit2 侧栏还原树源钉死（main.tsx 装配 + SessionListPanel 链）", () => {
  test("main.tsx：IS_SESSION_LIST_ONLY 分支 8 props 装配 + 镜像订阅 + session_groups_changed 版本化", () => {
    const src = ourSource("main.tsx");
    assert.match(src, /mirrorSessionStates\.value = conn\.sessionStates\.value \?\? \[\]/);
    assert.match(src, /sessionStates: mirrorSessionStates,/);
    assert.match(src, /activeSessionId: mirrorActiveSessionId,/);
    assert.match(src, /openSessionIds: mirrorOpenSessionIds,/);
    assert.match(src, /unreadSessionKeys: mirrorUnreadSessionKeys,/);
    assert.match(src, /liveElsewhereSessions: mirrorLiveElsewhereSessions,/);
    assert.match(src, /sessionGroupsVersion: mirrorSessionGroupsVersion,/);
    assert.match(src, /onReverseRequest\("session_groups_changed", async \(\) => \{/);
    assert.match(src, /mirrorSessionGroupsVersion\.value \+= 1;/);
    assert.match(src, /createElement\(SessionListPanel, sidebarProps\)/);
  });
  test("SessionListPanel.tsx：五条 effect 链 + unread 全链接线", () => {
    const src = ourSource("components/SessionListPanel.tsx");
    // ① forceAdopt
    assert.match(src, /if \(sessionGroupsVersion > 0\)/);
    assert.match(src, /fetchSessionGroups as \(opts\?: unknown\) => Promise<void>\)\(\{ forceAdopt: true \}\)/);
    // ② p 派生 + vq 合并
    assert.match(src, /\.filter\(\(info\) => !listedIds\.has\(info\.sessionId\)\)/);
    assert.match(src, /\.filter\(\(info\) => info\.title \|\| info\.state !== "idle"\)/);
    assert.match(src, /sessionRowFromStateInfo\(info\.sessionId, info\.state, info\.title\)/);
    assert.match(src, /vqSortedByLastModified\(\[\.\.\.localRows, \.\.\.derivedRows\]\)/);
    // ③④ 同步/recheck
    assert.match(src, /applyReportedStateRow\(row, "idle", now\)/);
    assert.match(src, /applyReportedStateRow\(row, info\.state, now\)/);
    assert.match(src, /listSessions as \(m\?: string\) => Promise<void>\)\("state_sync_retry"/);
    assert.match(src, /listSessions as \(m\?: string\) => Promise<void>\)\("live_elsewhere_sync"/);
    // ⑤ p.length 双重试
    assert.match(src, /if \(derivedRows\.length > 0\) \{/);
    // ⑥⑦ unread/openSessionIds + activeSession 派生 + refresh
    assert.match(src, /openSessionIds=\{openSessionIdsSignal\?\.value\}/);
    assert.match(src, /unreadSessionKeys=\{unreadSessionKeysSignal\?\.value\}/);
    assert.match(src, /liveElsewhereSessions=\{liveElsewhere as LiveElsewhereSession\[\] \| undefined\}/);
    assert.match(src, /mergedLocalRows\.find\(\(row\) => row\.sessionId\.value === activeId\)/);
    assert.match(src, /listSessions as \(m\?: string\) => Promise<void>\)\("refresh_button"/);
  });
});

/* ══════════════ 行为钉死（真挂载 + 推送驱动） ══════════════ */

describe("audit2 侧栏行为：sessionStates 同步（props 同步域）", () => {
  test("推送 states：running/waiting_input 落 busy/pendingInput + lastModifiedTime 推进 + 未列状态行回落 idle + 标题采纳", async () => {
    const { stores, push } = makeStores({
      ...baseResponders(),
      list_sessions_request: () => ({ sessions: SIDEBAR_ROWS }),
    });
    const mirrors = makeMirrors();
    const offs = wireMirrorsToConnection(stores, mirrors);
    const panel = await mountPanel(stores, mirrors);
    try {
      const rows = stores.sessions.sessions.value as Array<Record<string, any>>;
      assert.equal(rows.length, 3, "挂载链 list_sessions 回包 → 3 行信号形对象");
      // mergeServerSessions 按 lastModifiedTime 倒序（300>200>100 → [s3,s2,s1]），
      // 行定位必须按 id 取，不能按位
      const byId = (id: string): Record<string, any> => {
        const row = rows.find((r) => r.sessionId.value === id);
        assert.ok(row, `row ${id} 在列`);
        return row!;
      };
      const s1 = byId("s1");
      const s2 = byId("s2");
      const s3 = byId("s3");
      s3.busy.value = true; // 预置：s3 busy，推送不含 s3 → 应回落 idle
      const beforeS1 = s1.lastModifiedTime.value;
      // 原体 session_states_update 推送（@180228-180238 → ConnSignal → 镜像 → 面板）
      await act(async () => {
        push({
          type: "request",
          requestId: "push-1",
          request: {
            type: "session_states_update",
            sessions: [
              { sessionId: "s1", state: "running" },
              { sessionId: "s2", state: "waiting_input", title: "S2 新标题" },
            ],
            activeSessionId: "s1",
          },
        });
      });
      await flushHost();
      // s1 running：busy 翻真 + lastModifiedTime 推进（原 applyReportedState @195714：
      // e==="running" → advanceActivityTime）
      assert.equal(s1.busy.value, true, "s1 running → busy");
      assert.ok(s1.lastModifiedTime.value > beforeS1, "running → advanceActivityTime 推进");
      // s2 waiting_input：pendingInput 真 + 标题采纳（hasPersistedTitle 假 → 直写 summary）
      assert.equal(s2.busy.value, true);
      assert.ok(s2.pendingInput, "行 pendingInput 信号补齐（挂账 createSessionObject 缺失）");
      assert.equal(s2.pendingInput.value, true, "waiting_input → pendingInput");
      assert.equal(s2.summary.value, "S2 新标题", "无 persisted title → 宿主标题直写 summary");
      // s3 不在 states 列 → applyReportedState("idle")
      assert.equal(s3.busy.value, false, "未列状态行回落 idle");
    } finally {
      offs.forEach((off) => off());
      await panel.unmount();
    }
  });

  test("持久化标题采纳：hasPersistedTitle 行不覆写 summary，记账变化 → state_sync + 2s retry 双重试", async () => {
    const { stores, outbound, push } = makeStores({
      ...baseResponders(),
      list_sessions_request: () => ({
        sessions: [{ id: "s4", customTitle: "Persisted", lastActivity: 400, isCurrentWorkspace: true }],
      }),
    });
    const mirrors = makeMirrors();
    const offs = wireMirrorsToConnection(stores, mirrors);
    const panel = await mountPanel(stores, mirrors);
    try {
      const rows = stores.sessions.sessions.value as Array<Record<string, any>>;
      assert.equal(rows[0].hasPersistedTitle.value, true);
      await act(async () => {
        push({
          type: "request",
          requestId: "push-2",
          request: {
            type: "session_states_update",
            sessions: [{ sessionId: "s4", state: "idle", title: "宿主改题" }],
          },
        });
      });
      await flushHost();
      // 原 @309689：有 persisted title → 不覆写 summary，只记账
      assert.equal(rows[0].summary.value, "Persisted", "persisted title 不被宿主推送覆写");
      // 原 @309692-309693：记账变化 → state_sync 立即 + 2s 后 state_sync_retry
      const stateSync = outbound.filter(
        (m) => m.request.type === "list_sessions_request" && m.request.entryPoint === "state_sync",
      );
      assert.ok(stateSync.length >= 1, "记账变化 → listSessions(state_sync) 出站");
      await new Promise((r) => setTimeout(r, 2300)); // 原体裸 setTimeout(…, 2000, e)
      const retry = outbound.filter(
        (m) => m.request.type === "list_sessions_request" && m.request.entryPoint === "state_sync_retry",
      );
      assert.ok(retry.length >= 1, "2s 后 state_sync_retry 双重试出站");
    } finally {
      offs.forEach((off) => off());
      await panel.unmount();
    }
  });
});

describe("audit2 侧栏行为：p 派生状态行（派生状态行域）", () => {
  test("states 中不在本地列的条目派生信号行进列表（title 行渲染 + idle 无题行剔除）", async () => {
    const { stores, push } = makeStores({
      ...baseResponders(),
      list_sessions_request: () => ({ sessions: [] }),
    });
    const mirrors = makeMirrors();
    const offs = wireMirrorsToConnection(stores, mirrors);
    const panel = await mountPanel(stores, mirrors);
    try {
      assert.equal((stores.sessions.sessions.value as unknown[]).length, 0);
      await act(async () => {
        push({
          type: "request",
          requestId: "push-3",
          request: {
            type: "session_states_update",
            sessions: [
              { sessionId: "ghost-2", state: "idle", title: "Ghost 标题行" },
              { sessionId: "ghost-3", state: "idle" }, // 无题且 idle → 原 @309654 过滤剔除
            ],
          },
        });
      });
      await flushHost();
      // 原体 @309655-309657：派生行（D0.fromStateInfo）进 f 合并列 → SessionList 渲染
      assert.ok(
        panel.container.textContent!.includes("Ghost 标题行"),
        "有题派生行渲染（原 summary.value || 'Untitled'）",
      );
      const rowButtons = panel.container.querySelectorAll('button[class*="sessionItem"]');
      assert.equal(rowButtons.length, 1, "仅 ghost-2 一行（ghost-3 无题且 idle 被过滤）");
    } finally {
      offs.forEach((off) => off());
      await panel.unmount();
    }
  });
});

describe("audit2 侧栏行为：forceAdopt（版本域）", () => {
  test("session_groups_changed 推送 → 版本镜像 +1 → fetchSessionGroups 重拉出站", async () => {
    const { stores, outbound, push } = makeStores(baseResponders());
    const mirrors = makeMirrors();
    const offs = wireMirrorsToConnection(stores, mirrors);
    // main.tsx 侧栏分支的 session_groups_changed 版本化（原 case @180241-180242：
    // 连接面 sessionGroupsVersion.value++；重拉由 qFt forceAdopt effect 执行）
    stores.connection.onReverseRequest("session_groups_changed", async () => {
      mirrors.sessionGroupsVersion.value += 1;
      return {};
    });
    const panel = await mountPanel(stores, mirrors);
    try {
      await flushHost();
      const groupsCount = () =>
        outbound.filter((m) => m.request.type === "get_session_groups").length;
      const before = groupsCount(); // 挂载链已发一次（原 @309643 listSessionGroups）
      assert.ok(before >= 1, "挂载链 listSessionGroups 出站");
      await act(async () => {
        push({ type: "request", requestId: "push-4", request: { type: "session_groups_changed" } });
      });
      await flushHost();
      assert.equal(mirrors.sessionGroupsVersion.value, 1, "推送 → 版本镜像 +1");
      assert.ok(groupsCount() > before, "版本>0 → forceAdopt 重拉 get_session_groups 出站");
      // 再推一次 → effect 依赖 version 变化再拉（原 deps [l, e]）
      const mid = groupsCount();
      await act(async () => {
        push({ type: "request", requestId: "push-5", request: { type: "session_groups_changed" } });
      });
      await flushHost();
      assert.equal(mirrors.sessionGroupsVersion.value, 2);
      assert.ok(groupsCount() > mid, "版本再变 → 再拉");
    } finally {
      offs.forEach((off) => off());
      await panel.unmount();
    }
  });
});

describe("audit2 侧栏行为：unread/openSessionIds 全链 + liveElsewhere recheck", () => {
  test("openSessionIds+states → 行开态 StatusDot（running）；unreadSessionKeys → Unread 点", async () => {
    const { stores, push } = makeStores({
      ...baseResponders(),
      list_sessions_request: () => ({ sessions: SIDEBAR_ROWS }),
    });
    const mirrors = makeMirrors();
    const offs = wireMirrorsToConnection(stores, mirrors);
    const panel = await mountPanel(stores, mirrors);
    try {
      await act(async () => {
        push({
          type: "request",
          requestId: "push-6",
          request: {
            type: "session_states_update",
            sessions: [{ sessionId: "s1", state: "running" }],
            activeSessionId: "s1",
            openSessionIds: ["s1"],
            unreadSessionKeys: ["s2"],
          },
        });
      });
      await flushHost();
      // 原 @309916-309918 → SessionList openStateOf（resolveOpenState @306671）→
      // StatusDot data-status-dot + openStateAriaTitle @1507（holder undefined →
      // "Open in a tab — running"）
      const runningDot = panel.container.querySelector('span[data-status-dot="running"]');
      assert.ok(runningDot, "s1 开+running → running StatusDot 渲染");
      assert.equal(
        runningDot?.getAttribute("title"),
        "Open in a tab — running",
        "aria 标题 = openStateAriaTitle(openState, undefined)",
      );
      const unreadDot = panel.container.querySelector('span[data-status-dot="unread"]');
      assert.ok(unreadDot, "s2 unread → Unread StatusDot 渲染");
      assert.equal(unreadDot?.getAttribute("title"), "Unread");
    } finally {
      offs.forEach((off) => off());
      await panel.unmount();
    }
  });

  test("liveElsewhere 终端条目（不在本地列）→ sAe.check 首查 refresh → live_elsewhere_sync 出站", async () => {
    const { stores, outbound, push } = makeStores({
      ...baseResponders(),
      list_sessions_request: () => ({ sessions: [] }),
    });
    const mirrors = makeMirrors();
    const offs = wireMirrorsToConnection(stores, mirrors);
    const panel = await mountPanel(stores, mirrors);
    try {
      await flushHost(); // localSessionsLoaded 落真（原 x @309696 门控）
      const syncCount = () =>
        outbound.filter(
          (m) => m.request.type === "list_sessions_request" && m.request.entryPoint === "live_elsewhere_sync",
        ).length;
      assert.equal(syncCount(), 0);
      await act(async () => {
        push({
          type: "request",
          requestId: "push-7",
          request: {
            type: "session_states_update",
            sessions: [],
            liveElsewhereSessions: [
              { sessionId: "term-1", holder: "terminal", activity: "running", sameProject: true },
            ],
          },
        });
      });
      await flushHost();
      // 原 @309706-309708：w.current ??= new sAe()；check 首查（count 0<2/8，10s 冷却
      // 均过）→ refresh → listSessions("live_elsewhere_sync")
      assert.ok(syncCount() >= 1, "终端 live-elsewhere 首查 → live_elsewhere_sync 出站");
    } finally {
      offs.forEach((off) => off());
      await panel.unmount();
    }
  });
});
