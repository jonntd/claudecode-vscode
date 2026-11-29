/**
 * EmptyState —— 会话空态欢迎页（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   VAt @281308（115L）空态：吉祥物 Lg + 轮换提示语（11 条原文逐字保留）
 *   Nae @281261  首跑标志读取（localStorage "claude-vscode-first-run-bypassed"
 *                + storage 事件监听）；true → 随机提示，false → 默认文案
 *   KLe @281296  首跑标志写入
 *   Lg  @281266  像素风吉祥物 SVG（#D97757，viewBox 0 0 47 38，path 原样保留）
 *
 * 常量：qLe @281260；mp 模块 = AV_aEg；UAt 默认提示 @281305。
 * hooks 语义：B=useState Z=useEffect At=useMemo m/k=createElement me=Fragment
 */

import { createElement, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ProactiveSuggestions,
  StartupAnnouncement,
  AutoModeNotice,
  AutoDefaultNudge,
  TerminalBanner,
  startupAnnouncementPending,
} from "./ChatAreaParts";
import { Onboarding } from "./Onboarding";

/* logo 定义沿用原始 m/k 调用形态（两参 createElement） */
const m = (type: unknown, props: Record<string, unknown>): ReactNode =>
  createElement(type as never, props as never);
const k = m;
import type { HostContext } from "./MessageRow";

/* 样式模块：mp（AV_aEg，@281298——单行对象未入 styles.ts，本地内联） */
const mp = {
  container: "container_AV_aEg",
  messageContainer: "messageContainer_AV_aEg",
  message: "message_AV_aEg",
  keyboardShortcut: "keyboardShortcut_AV_aEg",
  key: "key_AV_aEg",
} as const;

/** qLe @281260 —— 首跑跳过标志的 localStorage 键 */
const FIRST_RUN_KEY = "claude-vscode-first-run-bypassed";

/** UAt @281305 —— 默认提示（未跳过首跑时固定显示） */
const DEFAULT_HINT: { text: ReactNode } = {
  text: "What to do first? Ask about this codebase or we can start writing code.",
};

/* ------------------------------------------------------------------ */
/* Lg @281266 —— 像素风吉祥物 SVG（path 原样）                           */
/* ------------------------------------------------------------------ */

export function MascotLogo({ width = 46, height = 45 }: { width?: number; height?: number }): ReactNode {
  return (
    <svg width={width} height={height} viewBox="0 0 47 38" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M5.08191 10.0769V0.938461H9.37422V10.0769H5.08191ZM9.23305 10.0769V0.938461H13.5254V10.0769H9.23305ZM13.3842 10.0769V0.938461H17.6765V10.0769H13.3842ZM17.5353 10.0769V0.938461H21.8276V10.0769H17.5353ZM21.6865 10.0769V0.938461H25.9788V10.0769H21.6865ZM25.8376 10.0769V0.938461H30.1299V10.0769H25.8376ZM29.9888 10.0769V0.938461H34.2811V10.0769H29.9888ZM34.1399 10.0769V0.938461H38.4322V10.0769H34.1399ZM38.291 10.0769V0.938461H42.5834V10.0769H38.291ZM0.930769 19.0769V9.93846H5.22308V19.0769H0.930769ZM5.08191 19.0769V9.93846H9.37422V19.0769H5.08191ZM9.23305 19.0769V14.5077H13.5254V19.0769H9.23305ZM13.3842 19.0769V9.93846H17.6765V19.0769H13.3842ZM17.5353 19.0769V9.93846H21.8276V19.0769H17.5353ZM21.6865 19.0769V9.93846H25.9788V19.0769H21.6865ZM25.8376 19.0769V9.93846H30.1299V19.0769H25.8376ZM29.9888 19.0769V9.93846H34.2811V19.0769H29.9888ZM34.1399 19.0769V14.5077H38.4322V19.0769H34.1399ZM38.291 19.0769V9.93846H42.5834V19.0769H38.291ZM42.4422 19.0769V9.93846H46.7345V19.0769H42.4422ZM5.08191 28.0769V18.9385H9.37422V28.0769H5.08191ZM9.23305 28.0769V18.9385H13.5254V28.0769H9.23305ZM13.3842 28.0769V18.9385H17.6765V28.0769H13.3842ZM17.5353 28.0769V18.9385H21.8276V28.0769H17.5353ZM21.6865 28.0769V18.9385H25.9788V28.0769H21.6865ZM25.8376 28.0769V18.9385H30.1299V28.0769H25.8376ZM29.9888 28.0769V18.9385H34.2811V28.0769H29.9888ZM34.1399 28.0769V18.9385H38.4322V28.0769H34.1399ZM38.291 28.0769V18.9385H42.5834V28.0769H38.291ZM5.08191 37.0769V27.9385H9.37422V37.0769H5.08191ZM13.3842 37.0769V27.9385H17.6765V37.0769H13.3842ZM29.9888 37.0769V27.9385H34.2811V37.0769H29.9888ZM38.291 37.0769V27.9385H42.5834V37.0769H38.291Z"
        fill="#D97757"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Nae @281261 —— 首跑标志（storage 事件跨窗口同步）                     */
/* ------------------------------------------------------------------ */

function useFirstRunBypassed(): boolean {
  const [bypassed, setBypassed] = useState(() =>
    typeof globalThis !== "undefined" && globalThis.localStorage
      ? globalThis.localStorage.getItem(FIRST_RUN_KEY) === "true"
      : false,
  );
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === FIRST_RUN_KEY) setBypassed(event.newValue === "true");
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return bypassed;
}

/** KLe @281296 —— 写入首跑标志 */
export function markFirstRunBypassed(): void {
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    globalThis.localStorage.setItem(FIRST_RUN_KEY, "true");
  }
}

/* ------------------------------------------------------------------ */
/* VAt @281308 —— 空态欢迎页                                            */
/* ------------------------------------------------------------------ */

/** 键位胶囊（Shift+Tab / ⌥K 等） */
function KeyCap({ label }: { label: string }): ReactNode {
  return <span className={mp.key}>{label}</span>;
}
function KeyCombo({ keys }: { keys: string[] }): ReactNode {
  return (
    <div className={mp.keyboardShortcut}>
      {keys.map((k) => (
        <KeyCap key={k} label={k} />
      ))}
    </div>
  );
}

export type PanelContext = HostContext & {
  assetUris?: { value?: unknown };
  isOnboardingEnabled?: { value: boolean };
  isOnboardingDismissed?: { value: boolean };
  dismissOnboarding?: () => void;
  showTerminalBanner?: { value: boolean };
  platform?: string;
};

export function EmptyState({ context }: { context: PanelContext }): ReactNode {
  // 11 条提示语（@281310-281358 逐字保留；jetbrains/windows 分支保留）
  const hints = useMemo(
    () =>
      [
        { text: "// TODO: Everything. Let’s start." },
        {
          text: (
            <>
              Ready to code?
              <br />
              Let's write something worth deploying.
            </>
          ),
        },
        { text: "Type /model to pick the right tool for the job." },
        {
          text: "Make a CLAUDE.md file for instructions Claude will read every single time.",
        },
        {
          text: "Tired of repeating yourself? Tell Claude to remember what you’ve told it using CLAUDE.md.",
        },
        {
          text: (
            <>
              Press{" "}
              <KeyCombo keys={["Shift", "Tab"]} /> to automatically approve code edits
            </>
          ),
        },
        {
          text: (
            <>
              Highlight any text and press{" "}
              <KeyCombo
                keys={
                  context.host === "jetbrains"
                    ? ["Ctrl", "Alt", "K"]
                    : [context.platform === "windows" ? "Alt" : "Option", "K"]
                }
              />{" "}
              to chat about it
            </>
          ),
        },
        {
          text: "Use Claude Code in the terminal to configure MCP servers. They’ll work here, too!",
        },
        {
          text: (
            <>
              Use planning mode to talk through big changes before a commit. Press{" "}
              <KeyCombo keys={["Shift", "Tab"]} /> to cycle between modes.
            </>
          ),
        },
        { text: "Type /model to pick the right tool for the job." },
        { text: "You’ve come to the absolutely right place!" },
      ] as Array<{ text: ReactNode }>,
    [context.platform, context.host],
  );
  const [hint, setHint] = useState(DEFAULT_HINT);
  const bypassed = useFirstRunBypassed();
  useEffect(() => {
    if (bypassed) {
      const random = Math.floor(Math.random() * hints.length);
      setHint(hints[random]!);
    } else {
      setHint(DEFAULT_HINT);
    }
  }, [hints, bypassed]);
  return (
    <div className={mp.container}>
      {/* 原版 Lg 默认 47x38（viewBox 0 0 47 38；此前 46x45 拉伸） */}
      <MascotLogo />
      <div className={mp.messageContainer}>
        <div className={mp.message}>{hint.text}</div>
      </div>
    </div>
  );
}
const GODE_LOGO_DATA_URI = "data:image/png;base64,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";
const WordmarkLogo = () => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
    <img
      src={GODE_LOGO_DATA_URI}
      alt="Gode Code"
      style={{
        width: "28px",
        height: "28px",
        borderRadius: "7px",
        flexShrink: 0,
        objectFit: "cover",
      }}
    />
    <span
      style={{
        fontSize: "20px",
        fontWeight: 600,
        letterSpacing: "-0.02em",
        color: "var(--app-primary-foreground)",
        lineHeight: 1,
      }}
    >
      Gode Code
    </span>
  </div>
);

/* ------------------------------------------------------------------ */
/* $At @281423 —— 空态包装器（onboarding 分支 + 横幅群 + 间隔）           */
/* ------------------------------------------------------------------ */

/* 样式模块：zW（5Dm21w @281061） */
const zW = {
  container: "container_5Dm21w",
  logo: "logo_5Dm21w",
  main: "main_5Dm21w",
  terminalBannerContainer: "terminalBannerContainer_5Dm21w",
} as const;

/* 待还原子组件（onboarding/建议/公告/横幅群/终端横幅） */
/* qse @5307174 —— 首跑引导（真身在 Onboarding.tsx：里程碑列表/详情/勾选/持久化） */
const QS = Onboarding;
const NAT = ProactiveSuggestions;
const ZAT = StartupAnnouncement;
const RAT = AutoModeNotice;
const AAT = AutoDefaultNudge;
const WAT = TerminalBanner;
export const hW = (v: unknown) => v; // @271372（恒等——原体即如此）；2026-11-17 起导出，placeholders.ts 以 isOnboardingEnabledFlag re-export 本体
const BAt = startupAnnouncementPending; // @281122（真身在 ChatAreaParts：MAt/OAt/FAt 全量）

/** $At @281423（57L）—— ChatArea 空态调用点 */
export function EmptyStatePanel({
  context,
  session,
  inputContainerHeight = 0,
  proactiveSuggestions = [],
  onSuggestionSelect,
}: {
  context: PanelContext;
  session: unknown;
  inputContainerHeight?: number;
  proactiveSuggestions?: unknown[];
  onSuggestionSelect?: (s: string) => void;
}): ReactNode {
  const [onboardingClosed, setOnboardingClosed] = useState(false);
  const onboardingEnabled =
    hW(context.isOnboardingEnabled?.value) && !context.isOnboardingDismissed?.value && !onboardingClosed;
  const yieldToAnnouncement = BAt(session);
  return (
    <div className={zW.container}>
      <div className={zW.logo}>
        <WordmarkLogo />
      </div>
      <div className={zW.main}>
        {onboardingEnabled ? (
          <QS
            mode="standalone"
            onClose={() => setOnboardingClosed(true)}
            assetUris={context.assetUris?.value as Record<string, { dark?: string } | undefined> | undefined}
            openURL={context.openURL}
            onPromptSuggestionClick={onSuggestionSelect}
            session={session as { logEvent?: (name: string, payload?: Record<string, unknown>) => void }}
            onDismissOnboarding={context.dismissOnboarding as ((source: "welcome" | "tooltip") => void) | undefined}
          />
        ) : (
          <>
            <EmptyState context={context} />
            {onSuggestionSelect && (
              <NAT suggestions={proactiveSuggestions} onSelect={onSuggestionSelect} session={session} />
            )}
          </>
        )}
        <ZAT session={session} />
        <RAT session={session} openURL={context.openURL} yieldToAnnouncement={yieldToAnnouncement} />
        <AAT session={session} openURL={context.openURL} />
      </div>
      {context.showTerminalBanner?.value && (
        <div className={zW.terminalBannerContainer}>
          <WAT context={context} />
        </div>
      )}
      <div style={{ height: inputContainerHeight }} />
    </div>
  );
}

