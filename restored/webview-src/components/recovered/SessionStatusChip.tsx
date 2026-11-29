/**
 * SessionStatusChip —— 会话头部的书签状态芯片(bookmarkHost 判空 + 书签开关按钮)。
 *
 * 原始符号:KIt @272050-272063(restored/webview/index.pretty.js),逐字对齐:
 *   function KIt({ session: e }) {
 *     if ((Dt(), e.bookmarkHost() === void 0)) return null;
 *     let t = t0(e).value.visible;
 *     return m(za, {
 *       ariaLabel: "Bookmarks",
 *       iconSize: 20,
 *       ariaExpanded: t,
 *       onClick: () => {
 *         if (t) mA(e);
 *         else zse(e, "header");
 *       },
 *       children: t ? m($5, {}) : m(aH, {}),
 *     });
 *   }
 *
 * 调用点:@309245 → m(KIt, { session: e.activeSession.value });
 * 渲染消费:AppShell.tsx:649 <SessionStatusChip session={sessions.activeSession.value} />。
 *
 * 依赖映射(既有恢复文件,直接 import,集成时无需去重):
 *   Dt  @177858(=VMe,信号自动订阅)→ useSignals(../../store.ts:79;全树 Dt=useSignals 约定)
 *   t0  @271974 → bookmarkPanelState(../ChatAreaParts.tsx:2352 定义,导出别名 @2994)
 *   mA  @272018 → hideBookmarksPanel(../ChatAreaParts.tsx:2961)
 *   zse @272006 → openBookmarksPanel(../ChatAreaParts.tsx:2967)
 *     —— 原版 zse 内部直接调 e.logEvent(...);恢复版把 logEvent 提为第 3 参,
 *        此处传 session.logEvent,与原版逐字等价(仅面板隐藏时记事件)。
 *   za  =PEt @267188 → IconButton(../ModalDiffDialog.tsx:586;iconSize 16/20 两档)
 *
 * 依赖图标(全树尚无导出副本,完整转写并 export):
 *   $5 @271814(=Vt(L8n)) → BookmarkSolidIcon(面板可见态)
 *   aH @255171(=Vt(cwn)) → BookmarkOutlineIcon(面板隐藏态)
 *   svg 属性与 path d 均逐字机器提取;原版为 forwardRef + title/titleId + props 透传,
 *   两处调用均为 m($5,{}) / m(aH,{}) 无 props,按 MessageRow.tsx 同款 { className }
 *   形态还原(芯片路径不触碰 title/ref)。
 *
 * 备注:任务提示中的 build@239986 与本符号依赖图对不上(pretty.js:239986 是
 *   Monaco 编辑器类 Pz 内部一行 `let l = Z0(a),`),转写按锚点实际依赖集完成。
 */

import type { ReactNode } from "react";
import { useSignals } from "../../store";
import { bookmarkPanelState, hideBookmarksPanel, openBookmarksPanel } from "../ChatAreaParts";
import { IconButton } from "../ModalDiffDialog";

/** 书签宿主面(bookmarkHost() 命中的 connection 子面;@195082 会话类字段,bookmarksSupported 门) */
export interface BookmarkChipHost {
  getSessionBookmarks: (sessionId: string) => Promise<unknown[]>;
  getBookmarkedResponses: (sessionId: string, uuids: string[]) => Promise<Record<string, unknown>>;
  updateSessionBookmark: (sessionId: string, uuid: string, bookmark: unknown) => Promise<unknown[]>;
}

/** KIt 实际消费的会话面(镜像 ChatAreaParts.tsx BookmarkSession @2158;原版 logEvent(e,t) @198229 data 透传) */
export interface SessionStatusChipSession {
  bookmarkHost(): BookmarkChipHost | undefined;
  sessionId?: { value?: string };
  sessionIdIsHeuristic?: boolean;
  logEvent: (name: string, data?: unknown) => void;
  [k: string]: unknown;
}

/** $5 @271814 —— 书签实心图标(heroicons solid;面板可见态) */
// 与 MessageRow.tsx 本地 $5 / ChatAreaParts.tsx 本地 BookmarkIcon 可能重复,集成时去重
export function BookmarkSolidIcon({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M6.32 2.577a49.255 49.255 0 0 1 11.36 0c1.497.174 2.57 1.46 2.57 2.93V21a.75.75 0 0 1-1.085.67L12 18.089l-7.165 3.583A.75.75 0 0 1 3.75 21V5.507c0-1.47 1.073-2.756 2.57-2.93Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** aH @255171 —— 书签描边图标(heroicons outline;面板隐藏态) */
// 与 MessageRow.tsx 本地 aH 可能重复,集成时去重
export function BookmarkOutlineIcon({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z"
      />
    </svg>
  );
}

/**
 * KIt @272050-272063 —— 书签状态芯片。
 *   bookmarkHost() === void 0(连接未就绪/书签不支持,@195082)→ 渲染 null;
 *   否则 IconButton(ariaLabel "Bookmarks"/iconSize 20):
 *     可见态 → 实心书签,点击 mA 收起;隐藏态 → 描边书签,点击 zse(e,"header") 展开。
 *   `t` 为渲染期快照(t0(e).value.visible),onClick 闭包按渲染时值分流 —— 原版逐字。
 */
export function SessionStatusChip({ session }: { session: SessionStatusChipSession }): ReactNode {
  useSignals(); // 原 Dt():早退分支之前调用(原版逗号表达式 Dt(),…)保持 hook 顺序
  if (session.bookmarkHost() === undefined) return null;
  const visible = bookmarkPanelState(session).value.visible; // 原 t0(e).value.visible
  return (
    <IconButton
      ariaLabel="Bookmarks"
      iconSize={20}
      ariaExpanded={visible}
      onClick={() => {
        if (visible) hideBookmarksPanel(session);
        else openBookmarksPanel(session, "header", session.logEvent);
      }}
    >
      {visible ? <BookmarkSolidIcon /> : <BookmarkOutlineIcon />}
    </IconButton>
  );
}
