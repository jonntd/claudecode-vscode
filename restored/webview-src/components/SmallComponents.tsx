/**
 * components/SmallComponents.tsx —— A2 小模块批：各样式哈希的消费组件还原。
 *
 * 每个小节 = 一个 CSS 哈希 + 其消费组件。所有哈希经 grep 确认 styles.ts 中
 * 不存在（`grep -c <hash> webview-src/styles.ts` 全部为 0），按规则在本文件
 * 内联样式常量（注明原符号与行号）；仅 07S1Yg（chatLayout）与 v41KHw
 * （stylesv41KHw）已存在于 styles.ts，从 ../styles 导入。
 *
 * 还原清单（消费组件 <150 行，全部还原）：
 *   CEmTFw  → CopyButton（原 O5，行 266191-266211）
 *   2Bg     → SessionsDialogDropdown（原 FFt，行 308231-308302）
 *   TeD6xA  → ContextMenu（原 gEt，行 266252-266280）
 *   P2QnnQ  → PieIcon/UsageIndicator/UsageButton（原 hPt/pPt/NMn，行 294417-294488）
 *   KPdslw  → HostUnresponsiveMessage/EmptyTab/shouldShowHostUnresponsive
 *             （原 mW/QIt/JIt/YIt，行 272079-272100）
 *   mLrg7g  → SecondaryLine（原 Er，行 266858-266863）
 *   S_dR4g  → UnreopenedNotice（原 NDt，行 283963-283981）
 *   GujgUQ  → Button（原 ol，行 272913-272925）
 *   88YE4g  → Banner（原 gy，行 290936-290952）
 *   FvGYOg  → Checkbox/TodoStatusCheckbox（原 B7/N9n，行 269462-269484）
 *   85ja6g  → ElsewhereOpenNotice（原 DDt，行 283945-283961）
 *   mpBgEA  → SubagentRows/SubagentRow/SubagentOverflowRow
 *             （原 XLe/QAt/lRn/cRn，行 281726-281778）
 *
 * 仅记录未还原（>150 行或跨域，见文件末尾「未还原清单」）：
 *   Ahxk3Q（Mae）行 281778；90gk3A（rle）行 292034；fKyNXw（XEt）行 268948；
 *   R6H5ZA（YEt）行 268808。
 *
 * 标识符映射（压缩名 → 语义名）：
 *   G→useRef  B→useState  Z→useEffect  ni→useLayoutEffect  Vt→forwardRef
 *   m/k→createElement  me→Fragment  ut→useCallback
 * 未知子组件按规则在本文件内定义本地占位（含原符号与行号），未改 placeholders.ts。
 */

import {
  forwardRef,
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CSSProperties,
  InputHTMLAttributes,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  ReactNode,
  RefObject,
  SVGProps,
} from "react";
import { chatLayout as Bt, stylesv41KHw as Wb } from "../styles";
import { SessionList } from "./placeholders";
import { useEngineSite, type EngineSiteStore } from "./engineSite";
import { EngineTreeView } from "./EngineTreeView";

// ════════════════════════════════════════════════════════════════════
// 通用辅助（原 NEt 266832 / tA 266851 —— 与 ModalDiffDialog.tsx 同源；
// 原 bundle 单点定义，因 placeholders.ts 禁改，两个还原文件各自内联）
// ════════════════════════════════════════════════════════════════════

/** 把回调包装成容器级点击/键盘激活 props（原 NEt，行 266832-266849） */
function clickableProps(onClick: () => void) {
  return {
    tabIndex: 0,
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      const { currentTarget, target } = event;
      if (!(target instanceof Element) || !currentTarget.contains(target))
        return;
      const inner = target.closest('button, [role="button"], a[href]');
      if (
        inner !== null &&
        inner !== currentTarget &&
        currentTarget.contains(inner)
      )
        return;
      onClick();
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) onClick();
      }
    },
    style: { cursor: "pointer" } as const,
  };
}

/** 可选回调的 role=button aria props（原 tA，行 266851-266857） */
function buttonAriaProps(
  onClick: (() => void) | undefined,
  label?: string,
): Record<string, unknown> {
  if (!onClick) return {};
  return {
    role: "button",
    ...(label !== undefined && { "aria-label": label }),
    ...clickableProps(onClick),
  };
}

// ════════════════════════════════════════════════════════════════════
// 图标（原 g5 = Vt(Axn) 行 254746-254751；rH = Vt(zxn) 行 254853；
// eu = Vt(Kxn) 行 254950-254951 —— heroicons 20×20 mini 系列）
// ════════════════════════════════════════════════════════════════════

type MiniIconProps = SVGProps<SVGSVGElement> & { title?: string; titleId?: string };

/** 勾选图标（原 Axn → g5，行 254740-254751） */
export const CheckIcon = forwardRef<SVGSVGElement, MiniIconProps>(
  function CheckIcon({ title, titleId, ...rest }, ref) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
        data-slot="icon"
        ref={ref}
        aria-labelledby={titleId}
        {...rest}
      >
        {title ? <title id={titleId}>{title}</title> : null}
        <path
          fillRule="evenodd"
          d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
          clipRule="evenodd"
        />
      </svg>
    );
  },
);

/** 剪贴板/复制图标（原 zxn → rH，行 254821-254853，双 path） */
export const CopyIcon = forwardRef<SVGSVGElement, MiniIconProps>(
  function CopyIcon({ title, titleId, ...rest }, ref) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
        data-slot="icon"
        ref={ref}
        aria-labelledby={titleId}
        {...rest}
      >
        {title ? <title id={titleId}>{title}</title> : null}
        <path
          fillRule="evenodd"
          d="M15.988 3.012A2.25 2.25 0 0 1 18 5.25v6.5A2.25 2.25 0 0 1 15.75 14H13.5v-3.379a3 3 0 0 0-.879-2.121l-3.12-3.121a3 3 0 0 0-1.402-.791 2.252 2.252 0 0 1 1.913-1.576A2.25 2.25 0 0 1 12.25 1h1.5a2.25 2.25 0 0 1 2.238 2.012ZM11.5 3.25a.75.75 0 0 1 .75-.75h1.5a.75.75 0 0 1 .75.75v.25h-3v-.25Z"
          clipRule="evenodd"
        />
        <path d="M3.5 6A1.5 1.5 0 0 0 2 7.5v9A1.5 1.5 0 0 0 3.5 18h7a1.5 1.5 0 0 0 1.5-1.5v-5.879a1.5 1.5 0 0 0-.44-1.06L8.44 6.439A1.5 1.5 0 0 0 7.378 6H3.5Z" />
      </svg>
    );
  },
);

/** 关闭 X 图标（原 Kxn → eu，行 254930-254951） */
export const CloseIcon = forwardRef<SVGSVGElement, MiniIconProps>(
  function CloseIcon({ title, titleId, ...rest }, ref) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
        data-slot="icon"
        ref={ref}
        aria-labelledby={titleId}
        {...rest}
      >
        {title ? <title id={titleId}>{title}</title> : null}
        <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
      </svg>
    );
  },
);

// ════════════════════════════════════════════════════════════════════
// CEmTFw —— CopyButton（原样式 cse 行 266190；组件 O5 行 266191-266211）
// ════════════════════════════════════════════════════════════════════

export const stylesCEmTFw = {
  copyButton: "copyButton_CEmTFw",
  copyIcon: "copyIcon_CEmTFw",
} as const;
const cse = stylesCEmTFw;

export interface CopyButtonProps {
  getText: () => string;
  className?: string;
  label?: string;
  onCopied?: (success: boolean) => void;
}

/** 代码块复制按钮：点击写剪贴板，成功后显示勾选 2 秒（原 O5） */
export function CopyButton({
  getText,
  className,
  label = "Copy code",
  onCopied,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  function handleCopy() {
    const text = getText();
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
          onCopied?.(true);
        },
        () => onCopied?.(false),
      );
  }
  return (
    <button
      className={`${cse.copyButton} ${className ?? ""}`}
      onClick={handleCopy}
      title={label}
      aria-label={`${label} to clipboard`}
    >
      {copied ? (
        <CheckIcon className={cse.copyIcon} />
      ) : (
        <CopyIcon className={cse.copyIcon} />
      )}
    </button>
  );
}

// ════════════════════════════════════════════════════════════════════
// TeD6xA —— ContextMenu（原样式 OEe 行 266249；组件 gEt 行 266252-266280）
// ════════════════════════════════════════════════════════════════════

export const stylesTeD6xA = {
  contextMenu: "contextMenu_TeD6xA",
  menuItem: "menuItem_TeD6xA",
} as const;
const OEe = stylesTeD6xA;

// 原 fEt WeakSet + mm（行 266241-266244）：gEt 在外部点击时对事件对象做标记。
// TODO: 写方在原 bundle 的其他模块（mm 以事件对象为键），此处 1:1 保留读侧行为。
const contextMenuEventMarks = new WeakSet<object>();
function markContextMenuEvent(event: object): void {
  contextMenuEventMarks.add(event);
}

export interface ContextMenuProps {
  href: string;
  x: number;
  y: number;
  onClose: () => void;
}

/** 链接右键菜单：仅一项 "Copy Link"，外部点击/Esc 关闭（原 gEt） */
export function ContextMenu({ href, x, y, onClose }: ContextMenuProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function handleMouseDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        markContextMenuEvent(event); // 原 mm(l)
        onClose();
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);
  function copyLink() {
    navigator.clipboard.writeText(href);
    onClose();
  }
  return (
    <div
      ref={containerRef}
      className={OEe.contextMenu}
      style={{ left: x, top: y }}
    >
      <button className={OEe.menuItem} onClick={copyLink}>
        Copy Link
      </button>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// 2Bg —— SessionsDialogDropdown（原样式 XRe 行 306192；组件 FFt 行 308231-308302）
// ════════════════════════════════════════════════════════════════════

export const stylesWc2Bg = {
  overlay: "overlay_Wc_2Bg",
  dropdown: "dropdown_Wc_2Bg",
} as const;
const XRe = stylesWc2Bg;

// Tle @5951703 —— 会话列表主体。真身已在 placeholders.tsx 以 SessionList 转写
// （本地/远端分组、搜索、重命名、归档、未读），FFt 行 308285-308302 的 props 与本页一一对应。
const SessionListView = SessionList;

export interface SessionsDialogDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  onOpen: () => void;
  // TODO: 会话数据结构未还原，暂以 any 兜底（与 AppShell 的 SessionsStore 对齐）
  localSessions: any[];
  localSessionsLoaded: boolean;
  remoteSessions: any[];
  remoteConnected: boolean;
  remoteReconnecting: boolean;
  remoteSessionsLoaded: boolean;
  onReconnectRemote: () => void;
  activeSession: any;
  onSessionClick: (session: any) => void;
  onRenameSession: (...args: any[]) => void;
  onArchiveSession: (...args: any[]) => void;
  onUnarchiveSession: (...args: any[]) => void;
  onOpenInNewWindow: (...args: any[]) => void;
  currentCwd: any;
  buttonRef: RefObject<HTMLButtonElement | null>;
  authMethod: any;
  onOpenURL: (url: string) => void;
}

/** 「历史会话」下拉：遮罩 + 按 anchor 按钮定位的对话框（原 FFt） */
export function SessionsDialogDropdown(props: SessionsDialogDropdownProps) {
  const {
    isOpen,
    onClose,
    onOpen,
    localSessions,
    localSessionsLoaded,
    remoteSessions,
    remoteConnected,
    remoteReconnecting,
    remoteSessionsLoaded,
    onReconnectRemote,
    activeSession,
    onSessionClick,
    onRenameSession,
    onArchiveSession,
    onUnarchiveSession,
    onOpenInNewWindow,
    currentCwd,
    buttonRef,
    authMethod,
    onOpenURL,
  } = props;
  const dropdownRef = useRef<HTMLDivElement>(null);
  const onOpenRef = useRef(onOpen);
  // 原为逗号表达式 if ((C.current = n, Z(...), !e)) —— 每次渲染都先同步 ref
  onOpenRef.current = onOpen;
  useEffect(() => {
    if (isOpen) onOpenRef.current();
  }, [isOpen]);
  if (!isOpen) return null;

  function handleSessionClick(session: any) {
    onSessionClick(session);
    if (!session.isRemote.value) onClose();
  }
  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }
  const rect = buttonRef.current?.getBoundingClientRect();
  const clientWidth = document.documentElement.clientWidth;
  const dropdownStyle: CSSProperties = rect
    ? {
        top: `${rect.bottom + 4}px`,
        ...(rect.left + rect.right < clientWidth
          ? { left: `${Math.max(16, rect.left)}px` }
          : { right: `${Math.max(16, clientWidth - rect.right)}px` }),
      }
    : {};
  return (
    <>
      <div
        className={XRe.overlay}
        onMouseDown={(event) => {
          event.preventDefault();
          onClose();
        }}
      />
      <div
        ref={dropdownRef}
        className={XRe.dropdown}
        style={dropdownStyle}
        role="dialog"
        aria-label="Past conversations"
        onKeyDown={handleKeyDown}
        tabIndex={-1}
      >
        <SessionListView
          localSessions={localSessions}
          localSessionsLoaded={localSessionsLoaded}
          remoteSessions={remoteSessions}
          remoteConnected={remoteConnected}
          remoteReconnecting={remoteReconnecting}
          remoteSessionsLoaded={remoteSessionsLoaded}
          onReconnectRemote={onReconnectRemote}
          activeSession={activeSession}
          onSessionClick={handleSessionClick}
          onRenameSession={onRenameSession}
          onArchiveSession={onArchiveSession}
          onUnarchiveSession={onUnarchiveSession}
          onOpenInNewWindow={onOpenInNewWindow}
          currentCwd={currentCwd}
          authMethod={authMethod}
          autoFocusSearch={true}
          onOpenURL={onOpenURL}
        />
      </div>
    </>
  );
}

// ════════════════════════════════════════════════════════════════════
// P2QnnQ —— 上下文用量饼图（原样式 cRe 行 294456；TMn/RMn 行 294417-294437；
// AMn 行 294438；hPt 行 294431；pPt 行 294458；NMn 行 294469）
// ════════════════════════════════════════════════════════════════════

export const stylesP2QnnQ = {
  usage: "usage_P2QnnQ",
  pie: "pie_P2QnnQ",
} as const;
const cRe = stylesP2QnnQ;

/** 内圈弧线路径，按用量档位（原 TMn，行 294417-294427） */
const PIE_ARC_PATHS = {
  50: "M10 5C10.6566 5 11.3068 5.12933 11.9134 5.3806C12.52 5.63188 13.0712 6.00017 13.5355 6.46447C13.9998 6.92876 14.3681 7.47995 14.6194 8.08658C14.8707 8.69321 15 9.34339 15 10C15 10.6566 14.8707 11.3068 14.6194 11.9134C14.3681 12.52 13.9998 13.0712 11.9134 14.6194C11.3068 14.8707 10.6566 15 10 15",
  75: "M10 5C10.9239 5 11.8298 5.256 12.617 5.73959C13.4043 6.22317 14.0422 6.91544 14.4599 7.73955C14.8776 8.56367 15.0587 9.4874 14.9833 10.4082C14.9079 11.3291 14.5788 12.211 14.0325 12.9562C13.4863 13.7013 12.7442 14.2805 11.8888 14.6295C11.0333 14.9785 10.0979 15.0837 9.18625 14.9333C8.27465 14.783 7.42253 14.383 6.72447 13.7777C6.02641 13.1724 5.50971 12.3856 5.23171 11.5045",
  99: "M10 5C11.1568 5 12.2778 5.4011 13.172 6.13495C14.0662 6.8688 14.6783 7.89 14.9039 9.02455C15.1296 10.1591 14.9549 11.3368 14.4096 12.357C13.8643 13.3772 12.9821 14.1767 11.9134 14.6194C10.8447 15.0621 9.65554 15.1205 8.54858 14.7847C7.44161 14.4489 6.48532 13.7397 5.84265 12.7779C5.19998 11.816 4.91069 10.6611 5.02408 9.50991C5.13746 8.35871 5.6465 7.28243 6.46447 6.46447",
} as const;

/** 外圈「剩余」弧线路径，99 档为 null（不渲染）（原 RMn，行 294427-294437） */
const PIE_REMAINING_PATHS = {
  50: "M7.25907 5.81822C6.54939 6.28337 5.96977 6.92149 5.57477 7.67248C5.17978 8.42347 4.9824 9.26263 5.00123 10.111C5.02006 10.9593 5.25448 11.7889 5.6824 12.5216C6.11033 13.2543 6.7177 13.8661 7.44732 14.2993",
  75: "M7.25907 5.81822C6.22763 6.49427 5.48242 7.52767 5.16666 8.71982",
  99: null,
} as const;

/** 用量百分比 → 档位（原 AMn，行 294438-294441） */
function pieBucket(percentage: number): 50 | 75 | 99 {
  if (percentage < 62.5) return 50;
  if (percentage < 87) return 75;
  return 99;
}

export interface PieIconProps {
  percentage: number;
  className?: string;
}

/** 上下文用量饼图（原 hPt，行 294431-294455） */
export function PieIcon({ percentage, className }: PieIconProps) {
  const bucket = pieBucket(percentage);
  const remainingPath = PIE_REMAINING_PATHS[bucket];
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ display: "block" }}
    >
      {remainingPath && (
        <path
          d={remainingPath}
          stroke="currentColor"
          strokeOpacity="0.15"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
      <path
        d={PIE_ARC_PATHS[bucket]}
        stroke="var(--app-claude-clay-button-orange)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export interface UsageIndicatorProps {
  usedTokens: number;
  contextWindow: number;
  onCompact: () => void;
  buttonClassName?: string;
}

/** 上下文用量入口：剩余 <50% 才显示（原 pPt，行 294458-294468） */
export function UsageIndicator({
  usedTokens,
  contextWindow,
  onCompact,
  buttonClassName,
}: UsageIndicatorProps) {
  const percentageUsed =
    contextWindow > 0 ? Math.min((usedTokens / contextWindow) * 100, 100) : 0;
  const remaining = 100 - percentageUsed;
  if (contextWindow === 0) return null;
  if (remaining >= 50) return null;
  return (
    <UsageButton
      percentageUsed={percentageUsed}
      onCompact={onCompact}
      buttonClassName={buttonClassName}
    />
  );
}

export interface UsageButtonProps {
  percentageUsed: number;
  onCompact: () => void;
  buttonClassName?: string;
}

/** 用量按钮 + 悬停 tooltip（原 NMn，行 294469-294488） */
export function UsageButton({
  percentageUsed,
  onCompact,
  buttonClassName,
}: UsageButtonProps) {
  const [hovered, setHovered] = useState(false);
  const remaining = 100 - percentageUsed;
  return (
    <div className={Wb.host}>
      <button
        type="button"
        className={`${cRe.usage} ${buttonClassName ?? ""}`}
        aria-label={`${Math.round(percentageUsed)}% context used — click to compact`}
        onClick={onCompact}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <PieIcon percentage={percentageUsed} className={cRe.pie} />
      </button>
      {hovered && (
        <FooterTooltip
          text={`${Math.round(remaining)}% of context remaining until auto-compact.`}
          hint="Click to compact now."
        />
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// FooterTooltip（原 TA，行 286725-286747；hTe 行 286712；kAn 行 286713-286720）
// 样式 Wb（host/popup/content/text/hint，v41KHw）已存在于 styles.ts。
// ════════════════════════════════════════════════════════════════════

/** tooltip 与锚点的间距（原 hTe，行 286712） */
const TOOLTIP_GAP = 8;

/** 向上找第一个非 visible 滚动容器并取其上下边界（原 kAn，行 286713-286720） */
function findScrollClipWindow(element: HTMLElement): {
  top: number;
  bottom: number;
} {
  for (let t = element.parentElement; t; t = t.parentElement)
    if (getComputedStyle(t).overflowY !== "visible") {
      const rect = t.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom };
    }
  return { top: 0, bottom: window.innerHeight };
}

export interface FooterTooltipProps {
  text: string;
  hint?: string;
}

/** footer 区域 tooltip：越界时自动翻转到下方（原 TA） */
export function FooterTooltip({ text, hint }: FooterTooltipProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const popup = popupRef.current;
    const host = popup?.offsetParent as HTMLElement | null;
    if (!popup || !host) return;
    const hostRect = host.getBoundingClientRect();
    if (popup.getBoundingClientRect().left < 0) {
      popup.style.right = "auto";
      popup.style.left = `${-hostRect.left}px`;
    }
    const popupHeight = popup.offsetHeight;
    const clip = findScrollClipWindow(host);
    if (
      hostRect.top - TOOLTIP_GAP - popupHeight < clip.top &&
      hostRect.bottom + TOOLTIP_GAP + popupHeight <= clip.bottom
    ) {
      popup.style.bottom = "auto";
      popup.style.top = "100%";
      popup.style.marginBottom = "0";
      popup.style.marginTop = `${TOOLTIP_GAP}px`;
    }
  }, []);
  return (
    <div className={Wb.popup} ref={popupRef} data-footer-overlay="">
      <div className={Wb.content}>
        <div className={Wb.text}>{text}</div>
        {hint !== undefined && <div className={Wb.hint}>{hint}</div>}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// KPdslw —— 宿主无响应提示（原样式 W7 行 272078；常量 mW/QIt/JIt/YIt 行
// 272079-272100；文案常量 GIt/ZIt/fW/Wse/XIt 行 272079-272087）
// ════════════════════════════════════════════════════════════════════

export const stylesKPdslw = {
  notice: "notice_KPdslw",
  emptyTab: "emptyTab_KPdslw",
} as const;
const W7 = stylesKPdslw;

export const HOST_UNRESPONSIVE_BASE_MESSAGE =
  // 原 GIt，行 272079
  "Claude Code stopped responding in this tab, usually because the editor restarted its extensions.";
export const HOST_UNRESPONSIVE_TAB_HINT =
  // 原 ZIt，行 272080
  "If this notice is still here after a minute, close this tab and reopen the conversation from the session list in the Claude Code sidebar.";
export const HOST_UNRESPONSIVE_MESSAGE = `${HOST_UNRESPONSIVE_BASE_MESSAGE} Your most recent messages may not have reached Claude. ${HOST_UNRESPONSIVE_TAB_HINT}`; // 原 fW，行 272081
export const HOST_RECOVERED_MESSAGE = // 原 Wse，行 272086
  "Claude Code is responding again in this tab, and the message box is back.";
export const HOST_RECOVERED_SIGNIN_MESSAGE = // 原 XIt，行 272087
  "Claude Code is responding again in this tab, and the sign-in screen is back.";

/** 无响应提示文案（登录中/是否在会话上方的变体）（原 YIt，行 272082-272085） */
export function hostUnresponsiveMessage(
  signInInFlight: boolean,
  overConversation: boolean,
): string {
  return `${HOST_UNRESPONSIVE_BASE_MESSAGE}${signInInFlight ? " Your sign-in may not have gone through." : ""} ${overConversation ? HOST_UNRESPONSIVE_TAB_HINT : "If this notice is still here after a minute, close this tab and sign in from the Claude Code sidebar."}`;
}

export interface HostUnresponsiveMessageProps {
  message?: string;
}

/** 无响应提示条（原 mW，行 272088-272090） */
export function HostUnresponsiveMessage({
  message = HOST_UNRESPONSIVE_MESSAGE,
}: HostUnresponsiveMessageProps) {
  return <div className={W7.notice}>{message}</div>;
}

export interface HostUnresponsiveState {
  hostUnresponsive: boolean;
  signedIn: boolean;
  teleporting: boolean;
  hasConversation: boolean;
}

/** 是否显示无响应提示（原 QIt，行 272091-272097） */
export function shouldShowHostUnresponsive({
  hostUnresponsive,
  signedIn,
  teleporting,
  hasConversation,
}: HostUnresponsiveState): boolean {
  return hostUnresponsive && signedIn && (teleporting || !hasConversation);
}

/** 空标签页：emptyTab 容器内嵌无响应提示（原 JIt，行 272098-272100） */
export function EmptyTab() {
  return (
    <div className={W7.emptyTab}>
      <HostUnresponsiveMessage />
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// mLrg7g —— SecondaryLine（原样式 HEe 行 266864；组件 Er 行 266858-266863）
// ════════════════════════════════════════════════════════════════════

export const stylesMLrg7g = {
  secondaryLine: "secondaryLine_mLrg7g",
  content: "content_mLrg7g",
} as const;
const HEe = stylesMLrg7g;

export interface SecondaryLineProps {
  children?: ReactNode;
  onClick?: () => void;
  expanded?: boolean;
}

/** 工具卡片副行（可点击折叠/展开）（原 Er） */
export function SecondaryLine({ children, onClick, expanded }: SecondaryLineProps) {
  return (
    <div
      className={HEe.secondaryLine}
      aria-expanded={expanded}
      {...buttonAriaProps(onClick)}
    >
      <span className={HEe.content}>{children}</span>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// GujgUQ —— Button（原样式 UIe 行 272909-272912；组件 ol 行 272913-272925）
// ════════════════════════════════════════════════════════════════════

export const stylesGujgUQ = {
  button: "button_GujgUQ",
  "vscode-light": "vscode-light_GujgUQ",
  primary: "primary_GujgUQ",
} as const;
const UIe = stylesGujgUQ;

export interface ButtonProps {
  children?: ReactNode;
  onClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** "default" | "primary"（原 variant 默认 "default"） */
  variant?: string;
  disabled?: boolean;
}

/** 通用按钮（原 ol） */
export function Button({
  children,
  onClick,
  variant = "default",
  disabled,
}: ButtonProps) {
  const className = [UIe.button, variant === "primary" ? UIe.primary : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <button type="button" className={className} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

// ════════════════════════════════════════════════════════════════════
// 88YE4g —— Banner（原样式 ATe 行 290935；组件 gy 行 290936-290952）
// ════════════════════════════════════════════════════════════════════

export const styles88YE4g = {
  banner: "banner_88YE4g",
  closeButton: "closeButton_88YE4g",
} as const;
const ATe = styles88YE4g;

export interface BannerProps {
  /** data-color 属性；浏览器连接条使用 "normal" | "error" */
  color?: string;
  children?: ReactNode;
  onClose?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  closeTooltip?: string;
}

/** 顶部横幅 + 右侧 12px 关闭按钮（原 gy） */
export function Banner({
  color = "normal",
  children,
  onClose,
  closeTooltip = "Close",
}: BannerProps) {
  return (
    <div className={ATe.banner} data-color={color}>
      {children}
      <button
        className={ATe.closeButton}
        onClick={onClose}
        aria-label={closeTooltip}
        title={closeTooltip}
      >
        <CloseIcon width={12} height={12} />
      </button>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// FvGYOg —— Checkbox（原样式 gIe 行 269461；B7 行 269462-269471；
// N9n 行 269472-269484）
// ════════════════════════════════════════════════════════════════════

export const stylesFvGYOg = {
  checkbox: "checkbox_FvGYOg",
} as const;
const gIe = stylesFvGYOg;

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className"> & {
  className?: string;
};

/** 原生 checkbox 包装（原 B7 = Vt(...)，行 269462-269471） */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  function Checkbox({ className, ...rest }, ref) {
    return (
      <input
        ref={ref}
        type="checkbox"
        className={className ? `${gIe.checkbox} ${className}` : gIe.checkbox}
        {...rest}
      />
    );
  },
);

export interface TodoStatusCheckboxProps {
  /** "completed" | "in_progress" | 其他（pending） */
  status: string;
}

/** Todo 状态指示：completed 勾选 / in_progress 半选（原 N9n，行 269472-269484） */
export function TodoStatusCheckbox({ status }: TodoStatusCheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (inputRef.current) {
      if (status === "completed") {
        inputRef.current.checked = true;
        inputRef.current.indeterminate = false;
      } else if (status === "in_progress") {
        inputRef.current.checked = false;
        inputRef.current.indeterminate = true;
      } else {
        inputRef.current.checked = false;
        inputRef.current.indeterminate = false;
      }
    }
  }, [status]);
  return <Checkbox ref={inputRef} disabled={true} />;
}

// ════════════════════════════════════════════════════════════════════
// 85ja6g —— 会话仍在别处打开提示（原样式 RDt 行 283947；TDt 行 283945；
// XRn/ADt/QRn 行 283948-283951；DDt 行 283952-283961）
// ════════════════════════════════════════════════════════════════════

export const styles85ja6g = {
  message: "message_85ja6g",
} as const;
const RDt = styles85ja6g;

/** 判定超时窗口（原 TDt，行 283945）：600000ms = 10 分钟 */
export const ELSEWHERE_OPEN_TIMEOUT_MS = 600000;

const ELSEWHERE_OPEN_MINUTES = Math.round(ELSEWHERE_OPEN_TIMEOUT_MS / 60000); // 原 XRn
export const OPEN_HERE_ANYWAY_LABEL = "Open here anyway"; // 原 ADt
export const ELSEWHERE_OPEN_NOTICE = `This conversation is still open somewhere else. Using it in two places at once can mix up its messages. If the extension restarted recently, a Claude process from before the restart may still be finishing. It usually ends on its own within about ${ELSEWHERE_OPEN_MINUTES} minutes. This notice stays until you choose ${OPEN_HERE_ANYWAY_LABEL}.`; // 原 QRn

export interface ElsewhereOpenNoticeProps {
  onOpenHere: () => void;
}

/** 「会话仍在别处打开」提示条（原 DDt） */
export function ElsewhereOpenNotice({ onOpenHere }: ElsewhereOpenNoticeProps) {
  return (
    <div className={W7.notice} role="status">
      <p className={RDt.message}>{ELSEWHERE_OPEN_NOTICE}</p>
      <Button onClick={onOpenHere}>{OPEN_HERE_ANYWAY_LABEL}</Button>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// S_dR4g —— 上次会话未成功重开提示（原样式 rTe 行 283961；eAn 行 283963；
// tAn 行 283965-283967；NDt 行 283968-283981）
// ════════════════════════════════════════════════════════════════════

export const stylesSDR4g = {
  notice: "notice_S_dR4g",
  message: "message_S_dR4g",
} as const;
const rTe = stylesSDR4g;

export const OPEN_IT_ANYWAY_LABEL = "Open it anyway"; // 原 eAn

/** 未重开提示文案（原 tAn，行 283965-283967） */
export function unreopenedMessage(
  title: string | undefined,
  unfinishedOpens: number,
): string {
  return `${title !== undefined ? `“${title}”` : "Your last conversation"} was not reopened. It did not finish opening the last ${unfinishedOpens} times, and opening it again may stop Claude Code from responding here.`;
}

export interface UnreopenedNoticeProps {
  title?: string;
  unfinishedOpens: number;
  onOpenAnyway: () => void;
}

/** 「上次会话未成功重开」提示条（原 NDt） */
export function UnreopenedNotice({
  title,
  unfinishedOpens,
  onOpenAnyway,
}: UnreopenedNoticeProps) {
  return (
    <div className={`${W7.notice} ${rTe.notice}`} role="status">
      <p className={rTe.message}>{unreopenedMessage(title, unfinishedOpens)}</p>
      <Button onClick={onOpenAnyway}>{OPEN_IT_ANYWAY_LABEL}</Button>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// mpBgEA —— Focus 视图子代理行（原样式 YLe 行 281726；XLe/QAt/lRn/cRn 行
// 281728-281778；文本/格式化辅助 行 275070-275113、178316、277767-277795；
// 样式 Qw（29QDkQ）行 281567-281570 —— styles.ts 无此哈希，内联）
// ════════════════════════════════════════════════════════════════════

export const stylesMpBgEA = {
  subagentRow: "subagentRow_mpBgEA",
} as const;
const YLe = stylesMpBgEA;

/** 原 Qw（focusFoldRow_29QDkQ / runningLabel_29QDkQ），行 281567-281570 */
export const styles29QDkQ = {
  focusFoldRow: "focusFoldRow_29QDkQ",
  runningLabel: "runningLabel_29QDkQ",
} as const;
const Qw = styles29QDkQ;

export interface SubagentTaskLike {
  taskId: string;
  description: string;
  summary?: string;
  recentTools?: string[];
  startTime: number;
  usage?: { totalTokens: number; toolUses: number };
  // TODO: 其余字段（status/error/nested/…）按调用方宽松兜底
  [key: string]: any;
}

/**
 * Focus 会话的三个被消费字段,按原体结构收窄(原 any/unknown + [key:string]:any)。
 * 原体 @281727:XLe 只从 session 取 engineSurface/messages/busy 三项;
 * 原体 @277706:wA 的消费形状——store 走 rowStanding/isHooked/noteUnoffered,
 * messages/busy 只取 .value(运行时为 StoreSignal<ChatMessage[]> / StoreSignal<boolean>,
 * store.ts:3272-3273),与 EngineSurfaceTasksView 的形参类型一致。
 * (纯类型收窄,运行时产物不变。)
 */
export interface FocusSessionLike {
  engineSurface?: EngineSiteStoreLike;
  messages: { value: unknown[] };
  busy: { value: boolean };
}

/* —— wA @5395810 —— 引擎接管的「子代理任务行」视图 ——
 *
 * Focus 视图把子代理任务行交给引擎：引擎接管 ToolUse 行时，任务行要显示插件
 * 画的版本；未接管时原样交给调用方的 children（自有渲染）。
 * 三个内部符号照原样落地：ELn 空 Map 哨兵、RRt 空数组哨兵、ILn 反向扫消息取
 * 每个 toolUseId 最后一次出现的行、PTt 用引擎改写的 input 覆盖任务描述。
 */

/** RRt / ELn @5395585 —— 空数组 / 空 Map 哨兵（引用相等判定用） */
const NO_ROWS: unknown[] = [];
const NO_CALLS = new Map<string, TaskCallRow>();

interface TaskCallRow {
  content: unknown;
  toolResult: { value?: unknown };
}

/** ILn @5395843 —— toolUseId → 消息行（从后往前扫，取最后一次出现） */
function callsById(messages: unknown[], ids: string[]): Map<string, TaskCallRow> {
  const wanted = new Set(ids);
  const found = new Map<string, TaskCallRow>();
  for (let index = messages.length - 1; index >= 0 && found.size < wanted.size; index -= 1) {
    const row = messages[index] as { content?: unknown[] } | undefined;
    if (!Array.isArray(row?.content)) continue;
    for (const block of row.content) {
      const inner = (block as { content?: { type?: string; id?: string } }).content;
      if (inner?.type === "tool_use" && inner.id !== undefined && wanted.has(inner.id)) {
        found.set(inner.id, block as TaskCallRow);
      }
    }
  }
  return found;
}

/** LTt @5349180 —— 在引擎改写的 input 里找「值等于任务描述」的那个键 */
function callFieldStoodFor(text: string | undefined, input: unknown, shownCall: unknown): string | undefined {
  if (text === undefined) return undefined;
  if (typeof input !== "object" || input === null || Array.isArray(input)) return undefined;
  const record = input as Record<string, unknown>;
  const key = Object.keys(record).find((name) => record[name] === text);
  if (key === undefined) return undefined;
  const shown = (shownCall as { input?: Record<string, unknown> } | undefined)?.input?.[key];
  return typeof shown === "string" ? shown : undefined;
}

/** PTt @5349138 —— 用引擎改写的 input 覆盖任务描述/提示词 */
function taskAsEngineDrawsIt(
  task: SubagentTaskLike,
  call: { input?: unknown },
  shownCall: unknown,
  absent: string | undefined,
): SubagentTaskLike {
  if (shownCall === undefined || shownCall === null) return task;
  const description = callFieldStoodFor(task.description, call.input, shownCall) ?? absent;
  return {
    ...task,
    description,
    prompt: task.prompt === undefined ? undefined : callFieldStoodFor(task.prompt, call.input, shownCall),
    summary: task.summary === task.description ? description : task.summary,
  } as SubagentTaskLike;
}

/** Xw @5391715 —— 单个 ToolUse 行的引擎绘制（未挂钩时不渲染任何东西） */
function EngineToolUseCall({
  store,
  content,
  isRunning,
  onOpenUrl,
}: {
  store: EngineSiteStoreLike;
  content: TaskCallRow;
  isRunning: boolean;
  onOpenUrl: (url: string) => void;
}): ReactNode {
  const block = content.content as { type?: string; id?: string; name?: string; input?: unknown };
  const site = useEngineSite({
    store: store as never,
    component: "ToolUse",
    instanceId: block.id ?? "",
    props: { name: block.name, input: block.input, isRunning },
    viewport: store.available.value ? (store.lastMeasuredViewport as never) : undefined,
    onOpenUrl,
  });
  if (site.tree === null) return null;
  return <EngineTreeView tree={site.tree} {...site.handlers} />;
}

/** wA @5395810 —— 子代理任务行集合（引擎接管时插件优先） */
export function EngineSurfaceTasksView({
  store,
  messages,
  busy,
  tasks,
  absent,
  unoffered,
  children,
}: {
  store: EngineSiteStoreLike;
  messages: { value: unknown[] };
  busy: { value: boolean };
  tasks: SubagentTaskLike[];
  absent?: string;
  unoffered?: string;
  children: (tasks: SubagentTaskLike[]) => ReactNode;
}): ReactNode {
  const held = store.rowStanding("ToolUse", "") !== "free";
  const idList = tasks.flatMap((task) => task.toolUseId ?? []).join(" ");
  const source = held && idList !== "" ? messages.value : NO_ROWS;
  const calls = useMemo(
    () => (source === NO_ROWS ? NO_CALLS : callsById(source, idList.split(" "))),
    [source, idList],
  );
  const isHooked = tasks.length > 0 && held && store.isHooked("ToolUse");
  useEffect(() => {
    if (isHooked) store.noteUnoffered(unoffered ?? "");
  }, [store, isHooked, unoffered]);
  const noop = useCallback((_url: string) => {}, []);
  const rows = children(
    tasks.map((task) => {
      const call = calls.get(task.toolUseId ?? "")?.content as { type?: string; id?: string; input?: unknown } | undefined;
      return call?.type === "tool_use"
        ? taskAsEngineDrawsIt(task, call, (store as { shownCallOf?: (id: string) => unknown }).shownCallOf?.(call.id ?? ""), absent)
        : task;
    }),
  );
  if (calls.size === 0) return rows;
  return (
    <>
      {[...calls].map(([id, call]) => (
        <EngineToolUseCall
          key={id}
          store={store}
          content={call}
          isRunning={busy.value}
          onOpenUrl={noop}
        />
      ))}
      {rows}
    </>
  );
}

/** 任务视图需要的引擎能力（EngineSurfaceManager 子集，宽松以便测试桩替换） */
export interface EngineSiteStoreLike extends EngineSiteStore {
  rowStanding: (component: string, instanceId: string) => "free" | "held" | "released";
  isHooked: (component: string) => boolean;
  noteUnoffered: (what: string) => void;
}

// —— 文本/格式化辅助（原 rc 178316 / q7 / lIn / Fb / xTt / wTt / CTt / STt /
//    kTt / ETt，行 275070-275113）——

/** 单复数（原 rc，行 178316-178318） */
function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

/** 秒级时长（原 q7，行 275104-275109） */
function formatDurationShort(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${seconds % 60}s`;
}

/** 分钟级时长（原 lIn，行 275111-275113） */
function formatDurationLong(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 60) return formatDurationShort(ms);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** token 数格式化（原 Fb，行 275096-275102） */
function formatTokenCount(tokens: number): string {
  if (tokens >= 1e6) return `${(tokens / 1e6).toFixed(1)}M`;
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}k`;
  return tokens.toString();
}

/** 单任务用量统计 [tokens, tools]（原 xTt，行 275070-275074） */
function taskUsageStats(task: SubagentTaskLike): [string, string] | undefined {
  if (task.usage === undefined || task.usage.totalTokens <= 0) return;
  const { totalTokens, toolUses } = task.usage;
  return [
    `${formatTokenCount(totalTokens)} tokens`,
    `${toolUses} ${pluralize(toolUses, "tool")}`,
  ];
}

/** 子代理行 label 文本（原 wTt，行 275075-275080） */
function taskLabelText(task: SubagentTaskLike): string {
  const latest = task.summary ?? task.recentTools?.at(-1);
  if (latest === undefined || latest === task.description)
    return task.description;
  return `${task.description}: ${latest}`;
}

/** 可见/溢出任务拆分（阈值 3，原 dLe 行 275081 + CTt 行 275081-275084） */
const VISIBLE_TASK_LIMIT = 3;
function splitVisibleOverflow(
  tasks: SubagentTaskLike[],
): { visible: SubagentTaskLike[]; overflow: SubagentTaskLike[] } {
  if (tasks.length <= VISIBLE_TASK_LIMIT + 1)
    return { visible: tasks, overflow: [] };
  return {
    visible: tasks.slice(0, VISIBLE_TASK_LIMIT),
    overflow: tasks.slice(VISIBLE_TASK_LIMIT),
  };
}

/** 溢出行 label（原 STt，行 275085-275087） */
function overflowLabel(count: number): string {
  return `+${count} more ${pluralize(count, "agent")}`;
}

/** 溢出行统计文本（原 kTt，行 275088-275095） */
function overflowStatsText(tasks: SubagentTaskLike[], now: number): string {
  let totalTokens = 0;
  let toolUses = 0;
  let elapsed = 0;
  for (const task of tasks) {
    if (task.usage !== undefined) {
      totalTokens += task.usage.totalTokens;
      toolUses += task.usage.toolUses;
    }
    elapsed += Math.max(0, now - task.startTime);
  }
  const combined = `${formatDurationLong(elapsed)} combined`;
  if (totalTokens <= 0) return combined;
  return [
    `${formatTokenCount(totalTokens)} tokens`,
    `${toolUses} ${pluralize(toolUses, "tool")}`,
    combined,
  ].join(" · ");
}

/** 单任务统计文本（原 ETt，行 275101-275102） */
function taskStatsText(task: SubagentTaskLike, now: number): string {
  const elapsed = formatDurationShort(now - task.startTime);
  const stats = taskUsageStats(task);
  return stats === undefined ? elapsed : [...stats, elapsed].join(" · ");
}

// —— 每秒重渲染 tick（原 AW 行 277767-277789 / zb 行 277792-277795）——

/** 以动态延迟重复执行回调（返回 null 停止）（原 AW） */
function useRepeatingCallback(
  callback: () => void,
  getDelay: (attempt: number) => number | null,
): void {
  const callbackRef = useRef(callback);
  const getDelayRef = useRef(getDelay);
  const attemptRef = useRef(0);
  const timeoutRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);
  useEffect(() => {
    getDelayRef.current = getDelay;
  }, [getDelay]);
  useEffect(() => {
    attemptRef.current = 0;
    function schedule() {
      callbackRef.current();
      const delay = getDelayRef.current(attemptRef.current);
      attemptRef.current++;
      if (delay !== null)
        timeoutRef.current = window.setTimeout(schedule, delay);
    }
    const first = getDelayRef.current(0);
    attemptRef.current = 1;
    if (first !== null) timeoutRef.current = window.setTimeout(schedule, first);
    return () => {
      if (timeoutRef.current !== undefined) clearTimeout(timeoutRef.current);
    };
  }, []);
}

/** 每秒触发一次重渲染（原 zb） */
function useClockTick(): void {
  const [, setTick] = useState(0);
  useRepeatingCallback(
    () => setTick((prev) => prev + 1),
    () => 1000,
  );
}

export interface SubagentRowsProps {
  session: FocusSessionLike;
  tasks: SubagentTaskLike[] | undefined;
}

/** Focus 视图的子代理任务行集合（原 XLe，行 281728-281740） */
export function SubagentRows({ session, tasks }: SubagentRowsProps) {
  if (tasks === undefined || tasks.length === 0) return null;
  return session.engineSurface ? (
    <EngineSurfaceTasksView
      // 原体 @281727:原样直传 e.engineSurface(类型已收窄,无需断言)
      store={session.engineSurface}
      messages={session.messages}
      busy={session.busy}
      tasks={tasks}
      absent="Agent"
      unoffered="what a running agent is doing now, or its summary (Focus view's agent rows)"
    >
      {subagentRowList}
    </EngineSurfaceTasksView>
  ) : (
    subagentRowList(tasks)
  );
}

/** 行列表 + 溢出汇总（原 QAt，行 281742-281751） */
function subagentRowList(tasks: SubagentTaskLike[]) {
  const { visible, overflow } = splitVisibleOverflow(tasks);
  return (
    <>
      {visible.map((task) => (
        <SubagentRow key={task.taskId} task={task} />
      ))}
      {overflow.length > 0 ? <SubagentOverflowRow tasks={overflow} /> : null}
    </>
  );
}

export interface SubagentRowProps {
  task: SubagentTaskLike;
}

/** 单个运行中子代理行（原 lRn，行 281753-281765） */
export function SubagentRow({ task }: SubagentRowProps) {
  useClockTick(); // 原 `zb(),` 逗号表达式开头
  return (
    <div
      className={`${Qw.focusFoldRow} ${Bt.timelineMessage} ${Bt.dotProgress} ${YLe.subagentRow}`}
      data-testid="focus-subagent-row"
    >
      <label className={Qw.runningLabel}>{taskLabelText(task)}</label>
      <span>{taskStatsText(task, Date.now())}</span>
    </div>
  );
}

export interface SubagentOverflowRowProps {
  tasks: SubagentTaskLike[];
}

/** 溢出汇总行（原 cRn，行 281767-281778） */
export function SubagentOverflowRow({ tasks }: SubagentOverflowRowProps) {
  useClockTick(); // 原 `zb(),` 逗号表达式开头
  return (
    <div
      className={`${Qw.focusFoldRow} ${Bt.timelineMessage} ${Bt.dotProgress} ${YLe.subagentRow}`}
      data-testid="focus-subagent-overflow-row"
    >
      <label className={Qw.runningLabel}>{overflowLabel(tasks.length)}</label>
      <span>{overflowStatsText(tasks, Date.now())}</span>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// 未还原清单（>150 行或跨域，按任务要求仅记录行号）
// ════════════════════════════════════════════════════════════════════

/** 原 Mae（cardLine_Ahxk3Q / focusRow_Ahxk3Q），行 281778。
 *  消费组件 iDt/oDt/mRn/gRn/rDt（行 281847-281970，合计 >150 行且深度耦合
 *  session store：Qpe/nDt/jpe/SVe/kVe/f8/ff/m8/g8/zV），未还原。 */
export const stylesAhxk3Q = {
  cardLine: "cardLine_Ahxk3Q",
  focusRow: "focusRow_Ahxk3Q",
} as const;

/** 原 rle（filterInput_90gk3A），行 292034。
 *  消费处：命令菜单过滤输入（行 292280，所属组件 >150 行）与
 *  行 307625 的对话框搜索输入（同为大型对话框内部），未还原。 */
export const styles90gk3A = {
  filterInput: "filterInput_90gk3A",
} as const;

/** 原 XEt（toolBodyWrapper_fKyNXw），行 268948。
 *  消费组件 rW（Write 工具类，行 268950-268992）属 ToolCard 工具类域
 *  （extends F7 基类，行 268811；ToolCard.tsx 已完成且禁改），未在此重复还原。 */
export const stylesFkyNXw = {
  toolBodyWrapper: "toolBodyWrapper_fKyNXw",
} as const;

/** 原 YEt（toolBodyWrapper_R6H5ZA），行 268808。
 *  消费组件 oW（Edit 工具类，行 268844-268906，体内使用 DiffEditorInline）
 *  同属 ToolCard 工具类域，未在此重复还原。 */
export const stylesR6H5ZA = {
  toolBodyWrapper: "toolBodyWrapper_R6H5ZA",
} as const;
