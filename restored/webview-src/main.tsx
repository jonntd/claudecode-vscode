/**
 * main.tsx —— webview 前端入口（还原版）。
 *
 * 通过 PanelConnection 连接扩展宿主 → 发送 init/get_claude_state/list_sessions
 * → 构建 store 图 → 渲染 AppShell（还原组件树）。
 *
 * 原版 cBn @310523 的忠实对应物，含三个启动契约（真机事故实证，勿删）：
 *   1. window.CLAUDE_PANEL_STARTED = true —— 宿主看门狗
 *      （panelController conclude @310524 原版首语句）取消标志；缺失时
 *      script load 事件判 never_started → ?retry=1 重跑仍无标志 → 错误屏
 *      "ran to its end without starting the panel"。
 *   2. CLAUDE_PANEL_FIRST_FAILURE 恢复上报（原 cBn @310526-310528）——
 *      首载失败重试成功后补报 {…report, recovered: true}（经已获取的
 *      connection.api 出站，避免二次 acquireVsCodeApi）。
 *   3. #claude-error 启动异常显示（原 aBn @310522）——catch 内写入堆栈。
 *
 * 另含两个真机空白事故（2026-11-15）衍生的诊断基础设施：
 *   - 全局未捕获异常 → log_event/webview_uncaught_error 出站（宿主日志可见，
 *     事故二"什么也不显示"当时不可诊断的直接教训；限流 5 条 + 同文去重）
 *   - CrashBoundary 包裹 AppShell —— React 渲染期崩溃显示可见错误屏而非
 *     整树卸载（#claude-error 只覆盖启动同步异常，覆盖不了后续渲染崩溃）
 *
 * 全局桥（gh 命名空间 + useSignals 自动订阅）必须在任何组件模块求值前就位——
 * 见 gh-bridge.ts（首位导入，ESM 求值顺序保证先于 AppShell 链）。
 */

import "./gh-bridge";
import { Component, type ReactNode, createElement } from "react";
import { createRoot } from "react-dom/client";
import { createStores, StoreSignal } from "./store";
import { AppShell } from "./components/AppShell";
import { SessionListPanel, type SessionListPanelProps } from "./components/SessionListPanel";

/** ConnSignal 结构最小面（connection.ts:17 —— main 不引连接模块，结构化类型即可；
 *  ConnSignal 不参与 useSignals 渲染期捕获，侧栏镜像必须落在 StoreSignal 上） */
type ConnSignalLike<T> = { value: T; subscribe(fn: (value: T) => void): () => void };
import { wireCodeColorizer } from "./components/MarkdownRenderer";
import { installUiI18n } from "./i18n/engine";
import { installObsidianGoldTheme } from "./obsidian-gold-theme";

/* 样式来源约定（勿再加回被构建清空的 css import）：
 *   1. 官方 webview/index.css —— 保持原样，不改。
 *   2. obsidian-gold-theme.ts —— 运行时注入的应用层主题（--app-* 令牌与组件覆盖）。
 * 构建使用 --loader:.css=empty，任何指向 .css 的 import 都会被清空成空模块，
 * 只会制造"以为生效了"的假象；历史上 cds-theme.css / composerStats.css 即因此成为死代码。 */

// ── 黑曜金全局主题覆盖（注入到 head 尾端，优先于宿主内联 :root 变量）──
installObsidianGoldTheme();

// ── 启动契约 1：看门狗取消标志（原 cBn 首语句）──
(globalThis as Record<string, unknown>).CLAUDE_PANEL_STARTED = true;

// ── monaco 代码着色接线（原 cBn @310526 第二语句：首渲染前接好，未接时
//    markdown 代码块无 mtk 语法着色——第二十六轮像素对照残差）──
wireCodeColorizer();

/* ── 未捕获异常上报（连接就绪后由 main 接线；先于渲染注册以覆盖首渲染）── */
type CrashReport = (kind: string, message: string, stack?: string) => void;
let reportCrash: CrashReport = () => {};
const reportedCrashes = new Set<string>();
let reportedCrashCount = 0;

class CrashBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    reportCrash("react_render", error.message, error.stack);
  }
  render() {
    if (this.state.error === null) return this.props.children;
    // 可见错误屏（替代整树卸载的空白）
    return createElement(
      "div",
      {
        style: {
          padding: "16px",
          fontFamily: "var(--vscode-editor-font-family, monospace)",
          fontSize: "12px",
          color: "var(--vscode-errorForeground, #f66)",
          whiteSpace: "pre-wrap",
        },
      },
      `Claude Code panel crashed: ${this.state.error.message}`,
      createElement("br"),
      createElement(
        "button",
        {
          onClick: () => this.setState({ error: null }),
          style: { marginTop: "8px", cursor: "pointer" },
        },
        "Reload panel",
      ),
    );
  }
}

try {
  // ── 创建连接 + store 图（PanelConnection → SessionsStore + HostContext）──
  const stores = createStores();

  // ── webview_focused 接线（原 boot @6025293:window focus 事件 + 初载
  //    document.hasFocus() 均发,宿主据此维护 lastFocusedChatSurface 焦点路由;
  //    此前 connection.webviewFocused 零调用 → 宿主焦点状态面缺失。审计 2026-11-21)──
  window.addEventListener("focus", () => stores.connection.webviewFocused());
  if (document.hasFocus()) stores.connection.webviewFocused();

  // ── 崩溃上报接线（限流 5 条 + 同文去重，防渲染循环刷屏）──
  reportCrash = (kind, message, stack) => {
    const key = `${kind}:${message}`;
    if (reportedCrashCount >= 5 || reportedCrashes.has(key)) return;
    reportedCrashCount++;
    reportedCrashes.add(key);
    try {
      // 带会话信道上报（信道信封路由到 logEvent；否则宿主 Channel not found 丢弃）
      const sessionObj = (stores.sessions as unknown as { activeSession?: { value?: Record<string, any> } })
        .activeSession?.value;
      const chId = sessionObj?.claudeChannelId as string | undefined;
      void stores.connection
        .sendRequest(
          {
            type: "log_event",
            eventName: "webview_uncaught_error",
            eventData: {
              kind,
              message: String(message).slice(0, 500),
              stack: String(stack ?? "").slice(0, 2000),
            },
          } as never,
          chId,
        )
        .catch(() => {});
    } catch {
      /* 连接不可用时静默 */
    }
  };
  window.addEventListener("error", (e) => {
    const err = e.error;
    reportCrash("uncaught", e.message ?? String(err ?? "unknown"), err?.stack);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const reason = (e as PromiseRejectionEvent).reason;
    reportCrash("rejection", String(reason ?? ""), (reason as Error | undefined)?.stack);
  });

  // ── 挂载（CrashBoundary：渲染期崩溃可见而非空白）──
  // IS_SESSION_LIST_ONLY（侧栏会话列表面板 webview）渲染 SessionListPanel——
  // 原版 boot @310593 早退分支；此前缺失 → 窄侧栏渲染完整聊天 UI → 布局全烂
  // （真机样式事故三，2026-11-15）。
  const rootEl = document.getElementById("root");
  if (rootEl) {
    const sessionListOnly =
      (window as unknown as { IS_SESSION_LIST_ONLY?: boolean }).IS_SESSION_LIST_ONLY === true;
    // ── 侧栏 8 props 装配（原 boot @310596-310610：m(qFt, {sessions, context,
    //    sessionStates, openSessionIds, unreadSessionKeys, liveElsewhereSessions,
    //    sessionGroupsVersion, activeSessionId}) 全传；qFt 签名 8 props @309619-309629
    //    1:1。此前只传 {sessions, context} → sessionStates 同步/派生状态行/
    //    forceAdopt/unread 全链缺位，审计 2026-11-21 批次②）──
    // 值源：原版 Iue 派生信号面 @178909-178919（Bn 计算信号读 connection 信号）。
    // 还原树 SessionsStore 未镜像这组侧栏信号，且 connection 侧 ConnSignal 不参与
    // useSignals 渲染期捕获（store.ts activeTracker 只登记 StoreSignal）→ boot 侧
    // StoreSignal 镜像 + ConnSignal 订阅同步：推送落值 → 镜像写 → 订阅组件重渲，
    // 可观察行为与原 Bn 派生一致。
    let sidebarProps: SessionListPanelProps | undefined;
    if (sessionListOnly) {
      const conn = stores.connection as unknown as {
        sessionStates: ConnSignalLike<Record<string, unknown>[] | undefined>;
        activeSessionId: ConnSignalLike<string | undefined>;
        openSessionIds: ConnSignalLike<string[] | undefined>;
        unreadSessionKeys: ConnSignalLike<string[] | undefined>;
        liveElsewhereSessions: ConnSignalLike<Record<string, unknown>[] | undefined>;
        onReverseRequest(type: string, handler: (request: Record<string, unknown>) => Promise<unknown>): void;
      };
      const mirrorSessionStates = new StoreSignal<Record<string, unknown>[]>([]);
      const mirrorActiveSessionId = new StoreSignal<string | undefined>(undefined);
      const mirrorOpenSessionIds = new StoreSignal<string[] | undefined>(undefined);
      const mirrorUnreadSessionKeys = new StoreSignal<string[] | undefined>(undefined);
      const mirrorLiveElsewhereSessions = new StoreSignal<Record<string, unknown>[] | undefined>(undefined);
      const mirrorSessionGroupsVersion = new StoreSignal<number>(0);
      const syncMirrors = () => {
        mirrorSessionStates.value = conn.sessionStates.value ?? []; // 原 @178909 ?? []
        mirrorActiveSessionId.value = conn.activeSessionId.value;
        mirrorOpenSessionIds.value = conn.openSessionIds.value;
        mirrorUnreadSessionKeys.value = conn.unreadSessionKeys.value;
        mirrorLiveElsewhereSessions.value = conn.liveElsewhereSessions.value;
      };
      conn.sessionStates.subscribe(syncMirrors);
      conn.activeSessionId.subscribe(syncMirrors);
      conn.openSessionIds.subscribe(syncMirrors);
      conn.unreadSessionKeys.subscribe(syncMirrors);
      conn.liveElsewhereSessions.subscribe(syncMirrors);
      syncMirrors();
      // session_groups_changed 推送版本化（原 case @180241-180242：连接面
      // sessionGroupsVersion.value++ —— 推送只增版本，重拉由 qFt forceAdopt effect
      // @309630-309634 消费执行）。还原树 store.ts:4303 处理器直拉
      // fetchSessionGroups 且无版本载体；侧栏 webview 内以镜像版本信号**替换**注册
      // （reverseHandlers 为 Map，set 覆盖）：版本++ 交给 qFt effect 重拉
      // （fetchSessionGroups 无 groupWriteSeq 竞控 = 每拉必采纳，forceAdopt 语义等价）。
      // 聊天面（!sessionListOnly）不动 store 处理器。
      stores.connection.onReverseRequest("session_groups_changed", async () => {
        mirrorSessionGroupsVersion.value += 1;
        return {};
      });
      sidebarProps = {
        sessions: stores.sessions,
        context: stores.context,
        sessionStates: mirrorSessionStates,
        activeSessionId: mirrorActiveSessionId,
        openSessionIds: mirrorOpenSessionIds,
        unreadSessionKeys: mirrorUnreadSessionKeys,
        liveElsewhereSessions: mirrorLiveElsewhereSessions,
        sessionGroupsVersion: mirrorSessionGroupsVersion,
      };
    }
    createRoot(rootEl).render(
      createElement(
        CrashBoundary,
        null,
        sessionListOnly
          ? createElement(SessionListPanel, sidebarProps)
          : createElement(AppShell, { sessions: stores.sessions, context: stores.context }),
      ),
    );
    // ── 有意添加(用户定制,非 1:1;原版无 i18n):UI 中文显示层。
    //    渲染提交后安装(首遍全量 + MutationObserver 兜底);只改 DOM 显示,
    //    不碰出站载荷/协议键,协议基线与语义测试不受影响。见 i18n/engine.ts。──
    installUiI18n();
  }

  // ── CSS 健康诊断（真机样式事故 2026-11-15）。宿主日志投影规则
  // （uiChannel.serializeWebviewMessageForLog）：request 的未知键只有布尔值
  // 原样透传（键名保留），字符串/数值/对象一律 describeValue 脱敏——所以本
  // 诊断全部用**自描述布尔键**编码（数值降为阈值布尔），日志行即可读。
  // 附自愈：主链接无 sheet 时追加缓存击穿重试链接——webview service worker
  // 按整 URL 缓存，同路径原位换文件可能拿到陈旧缓存。──
  setTimeout(() => {
    try {
      const links = [...document.querySelectorAll('link[rel="stylesheet"]')] as HTMLLinkElement[];
      const primary = links[0];
      const rulesCount = (sheet: StyleSheet | null): number => {
        if (!sheet) return -1;
        try {
          return sheet.cssRules.length;
        } catch {
          return -2;
        }
      };
      const primaryRules = rulesCount(primary?.sheet ?? null);
      const rootStyle = getComputedStyle(document.documentElement);
      const fg = rootStyle.getPropertyValue("--vscode-foreground").trim();
      const themeKind = rootStyle.getPropertyValue("--vscode-theme-kind").trim();
      const bodyDisplay = getComputedStyle(document.body).display;
      const rootDisplay = rootEl ? getComputedStyle(rootEl).display : "";
      const href = String(primary?.getAttribute("href") ?? "");
      // 环境全量取证:IDE 注入的 --vscode-* 变量值(CSS 用到的全集)+ 关键元素
      // 计算样式 + DOM 顶层结构——数据反推真实视觉状态
      const env: Record<string, string> = {};
      for (const name of [
        "editor-background", "editor-foreground", "foreground", "descriptionForeground",
        "sideBar-background", "sideBar-foreground", "sideBar-border",
        "input-background", "input-foreground", "input-border",
        "button-background", "button-foreground", "button-hoverBackground",
        "menu-background", "menu-foreground", "menu-border",
        "badge-background", "badge-foreground",
        "textLink-foreground", "textCodeBlock-background", "textPreformat-foreground", "textPreformat-background",
        "textBlockQuote-background", "textBlockQuote-border",
        "panel-border", "widget-border", "focusBorder", "errorForeground",
        "icon-foreground", "list-hoverBackground", "list-activeSelectionBackground",
        "toolbar-hoverBackground", "tab-activeBackground", "tab-activeForeground",
        "banner-background", "banner-foreground", "banner-iconForeground",
        "checkbox-background", "dropdown-background", "editorWidget-background",
        "chat-font-size", "chat-font-family", "editor-font-family", "editor-font-size",
      ]) {
        const v = rootStyle.getPropertyValue(`--vscode-${name}`).trim();
        if (v) env[name] = v.slice(0, 40);
      }
      const bodyCS = getComputedStyle(document.body);
      const headerEl = rootEl?.querySelector('[class*="header_"]');
      const headerCS = headerEl ? getComputedStyle(headerEl) : null;
      const fieldsetEl = rootEl?.querySelector("fieldset");
      const fieldsetCS = fieldsetEl ? getComputedStyle(fieldsetEl) : null;
      const sheets: Array<{ rules: number; href: string | null; inline: boolean }> = [];
      for (let i = 0; i < document.styleSheets.length; i++) {
        const s = document.styleSheets[i] as CSSStyleSheet;
        let rules = -1;
        try {
          rules = s.cssRules.length;
        } catch {
          rules = -2;
        }
        sheets.push({ rules, href: s.href ? String(s.href).slice(-50) : null, inline: !s.href });
      }
      const rootChildren = rootEl
        ? Array.from(rootEl.children).map((c) => String((c as HTMLElement).className).slice(0, 40))
        : [];

      // 宿主 case webview_css_health 以 logger.log 原样落 JSON——回传全量真实值
      // (bundleVersion 用于陈旧缓存取证:每个 webview 跑哪个 build 一目了然)
      // 有意诊断通道,原版无此类型（原版宿主/webview 双侧 grep webview_css_health
      // 零命中,原版未知请求类型走 default throw Error("Unknown request type.")
      // @3014349;还原侧 webview→host 附加探针,启动 1200ms 一次性发送、失败静默）。
      // 审计 2026-11-21 批次 W（宿主 case 注释归批次 H,src 侧不动）。
      void stores.connection
        .sendRequest(
          {
            type: "webview_css_health",
            bundleVersion: (window as unknown as { CLAUDE_WEBVIEW_VERSION?: string }).CLAUDE_WEBVIEW_VERSION ?? "(none)",
            cssLoaded: !!primary?.sheet,
            cssRules: primaryRules,
            styleSheets: sheets,
            env,
            computed: {
              bodyBg: bodyCS.backgroundColor,
              bodyColor: bodyCS.color,
              headerBg: headerCS?.backgroundColor ?? "(none)",
              fieldsetBorderColor: fieldsetCS?.borderTopColor ?? "(none)",
            },
            domTop: rootChildren,
            vscodeForeground: fg || "(empty)",
            vscodeThemeKind: themeKind || "(empty)",
            bodyDisplay,
            rootDisplay,
            bodyFontFamily: bodyCS.fontFamily.slice(0, 60),
            linkHref: href.slice(-80),
            retryLinksAppended: !!primary && !primary.sheet,
          } as never,
        )
        .catch(() => {});
      if (primary && !primary.sheet) {
        for (const tag of ["r1", "r2"]) {
          const retry = document.createElement("link");
          retry.rel = "stylesheet";
          const sep = href.includes("?") ? "&" : "?";
          retry.href = `${href}${sep}cc=${tag}${Date.now()}`;
          document.head.appendChild(retry);
        }
      }
    } catch {
      /* 诊断自身异常不影响运行 */
    }
  }, 1200);

  // ── 启动契约 2：首载失败恢复上报（经已获取的 connection.api 出站）──
  const firstFailure = (globalThis as Record<string, unknown>).CLAUDE_PANEL_FIRST_FAILURE;
  if (firstFailure !== undefined) {
    stores.connection.api.postMessage({
      ...(firstFailure as Record<string, unknown>),
      recovered: true,
    });
  }
} catch (error) {
  // ── 启动契约 3：启动异常显示（原 aBn @310522）──
  const target = document.querySelector("#claude-error");
  const stack = error instanceof Error ? (error.stack ?? String(error)) : String(error);
  if (target) target.textContent = stack;
  else console.error("Claude Code panel failed to start:", stack);
}
