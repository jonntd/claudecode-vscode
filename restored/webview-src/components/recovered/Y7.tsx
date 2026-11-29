/**
 * Y7 —— 终端图标(chevron + 下划线,方框外壳),size 默认 16,viewBox 0 0 20 20。
 * 用途:kickback 对话框头 / 命令菜单 trailing。
 *
 * 原始符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   HAt @281191 —— Y7 专属 CSS module 类映射:var HAt = { icon: "icon_4yNfQQ" };
 *     (index.css:.icon_4yNfQQ{fill:var(--app-secondary-foreground);flex-shrink:0;width:16px;height:16px})
 *   Y7 @281192-281213 —— function Y7({ size: e = 16 }) → k("svg", { className: HAt.icon,
 *     width: e, height: e, viewBox: "0 0 20 20", xmlns: …, children: [m("path",…),
 *     m("path",…), m("path", { fillRule: "evenodd", clipRule: "evenodd", … })] })
 *
 * 调用点(pretty.js):
 *   281221  m(Y7, {})            —— kickback 横幅 "Prefer the Terminal experience?" 图标
 *   295894  m(Y7, { size: 24 })  —— terminal-kickback 命令菜单 trailingComponent
 *   295992  m(Y7, { size: 24 })  —— kickback 对话框头(dialogHeader)
 *   303685  m(Y7, { size: 24 })  —— trailingComponent(同 295894)
 *
 * hooks 语义:k/m = createElement(react-jsx automatic runtime 等价)。三条 path d
 * 逐字机器提取(363/134/275 字符),未手抄。注意:CSS 类把 width/height 钉在 16px,
 * 故传 size: 24 时属性值 24 会被该 CSS 覆盖回 16px —— 原版行为即如此,1:1 保留。
 * svg 无 fill 属性,填充色由 .icon_4yNfQQ 的 fill 提供。
 */

import type { ReactNode } from "react";

/** HAt @281191 —— Y7 专属类映射(全仓仅 281194 一处使用,不导出) */
const HAt = { icon: "icon_4yNfQQ" };

/** Y7 @281192-281213 —— 终端图标 */
export function Y7({ size = 16 }: { size?: number }): ReactNode {
  return (
    <svg
      className={HAt.icon}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M5.14648 7.14648C5.34175 6.95122 5.65825 6.95122 5.85352 7.14648L8.35352 9.64648C8.44728 9.74025 8.5 9.86739 8.5 10C8.5 10.0994 8.47037 10.1958 8.41602 10.2773L8.35352 10.3535L5.85352 12.8535C5.65825 13.0488 5.34175 13.0488 5.14648 12.8535C4.95122 12.6583 4.95122 12.3417 5.14648 12.1465L7.29297 10L5.14648 7.85352C4.95122 7.65825 4.95122 7.34175 5.14648 7.14648Z" />
      <path d="M14.5 12C14.7761 12 15 12.2239 15 12.5C15 12.7761 14.7761 13 14.5 13H9.5C9.22386 13 9 12.7761 9 12.5C9 12.2239 9.22386 12 9.5 12H14.5Z" />
      <path fillRule="evenodd" clipRule="evenodd" d="M16.5 4C17.3284 4 18 4.67157 18 5.5V14.5C18 15.3284 17.3284 16 16.5 16H3.5C2.67157 16 2 15.3284 2 14.5V5.5C2 4.67157 2.67157 4 3.5 4H16.5ZM3.5 5C3.22386 5 3 5.22386 3 5.5V14.5C3 14.7761 3.22386 15 3.5 15H16.5C16.7761 15 17 14.7761 17 14.5V5.5C17 5.22386 16.7761 5 16.5 5H3.5Z" />
    </svg>
  );
}
