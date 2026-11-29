/**
 * components/recovered/McpActionLink.tsx —— MCP 锚点动作链接（1:1 还原）。
 *
 * 原始符号（restored/webview/index.pretty.js 行号）：
 *   Mb @265999-266001  function Mb(e) { (e.preventDefault(), e.stopPropagation()); }
 *   aa @266002-266012  function aa({ onAction: e, className: t, style: n, children: i })
 *                        → m("a", { href: "#", className: t, style: n,
 *                            onClick: (o) => { (Mb(o), e()); }, children: i })
 *
 * 交叉验证（build 产物 restored/webview/index.js，即本 ask 的 build@243164）：
 *   mbPreventDefault @243144-243147 与 McpActionLink @243164-243181 逐字一致
 *   （后者即 aa 的改名导出），调用点 @254732（className=Ee.retryLink 的 Retry）
 *   及 @255011（McpExternalLink 复用同一 mbPreventDefault）。
 *
 * 行为（原版字面语义）：
 *   - 渲染 <a href="#">，className / style / children 透传；
 *   - 点击：先 Mb（preventDefault + stopPropagation，阻断锚点跳转与冒泡），
 *     再调用 onAction()（无参）。
 *   - 调用点：McpDialog Retry（Ee.retryLink）、OAuth "Re-open authentication
 *     page"（Ee.link）、@283905+ 三处 style=Vae 的动作链接等。
 *
 * Mb 为 bundle 级共享辅助（原 aa/Ch 共用），本文件保留私有副本；
 * PermissionBanners.tsx 内亦有一份内联实现，集成时统一去重。
 */

import type { CSSProperties, MouseEvent, ReactNode } from "react";

export interface McpActionLinkProps {
  /** 点击回调（原 e；在 Mb 之后调用，不收事件对象） */
  onAction: () => void;
  /** 锚点类名（原 t） */
  className?: string;
  /** 锚点内联样式（原 n） */
  style?: CSSProperties;
  /** 锚点内容（原 i） */
  children?: ReactNode;
}

/** Mb @265999-266001 —— 阻止默认行为（锚点跳转）与事件冒泡 */
function Mb(event: MouseEvent<HTMLAnchorElement>): void {
  event.preventDefault();
  event.stopPropagation();
}

/** 锚点动作链接（原 aa @266002-266012）：href="#" 的伪链接按钮 */
export function McpActionLink({
  onAction,
  className,
  style,
  children,
}: McpActionLinkProps): ReactNode {
  return (
    <a
      href="#"
      className={className}
      style={style}
      onClick={(event) => {
        Mb(event);
        onAction();
      }}
    >
      {children}
    </a>
  );
}
