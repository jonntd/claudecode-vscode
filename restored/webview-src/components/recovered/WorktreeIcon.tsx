/**
 * WorktreeIcon —— worktree 分支 SVG 图标(Fe 壳 + 原始 path,1:1 转写)。
 *
 * 原始符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   wIe @270188-270194 —— `(e) => m(Fe, { ...e, children: m("path", { d: "…" }) })`
 *
 * 调用点(pretty.js):
 *   309343  m(wIe, { size: 14, className: kl.worktreeBannerIcon })
 *           —— "This session is in worktree" 横幅图标(AppShell.tsx:746 已按此接回)
 *   (任务注 build@240125 与本文件索引中的 wIe 引用不对应,240125 行为 ZSt
 *    "editor.action.openLink" 命令类;以实际引用 309343 为准 —— 同
 *    EditPencilHintIcon 对 build@239871 的处理先例)
 *
 * hooks 语义:m = createElement(react-jsx automatic runtime,两参调用等价);
 * path d 789 字符逐字机器提取,未手抄。原版 { ...e, children: m("path", …) }
 * 固定注入 path —— 传入的 children 总会被覆盖,故公开类型不含 children。
 */

import type { ReactNode } from "react";

/* Fe @270153-270187 —— 图标壳:size→vector 映射(H9n),svg 包 flex 居中 div。
 * 与 components/MessageRow.tsx:4200 的 Fe 重复(该处为模块私有、未导出,
 * 无法直接 import)—— // 与 recovered/Fe.tsx 可能重复,集成时去重 */
const H9n: Record<number, number> = { 12: 16, 14: 16, 16: 20, 20: 20, 24: 24, 28: 28, 32: 32 };

export function Fe({
  size = 20,
  vectorSizeOverride,
  className,
  alt,
  viewBox = "0 0 20 20",
  children,
}: {
  size?: number;
  vectorSizeOverride?: number;
  className?: string;
  alt?: string;
  viewBox?: string;
  children?: ReactNode;
}): ReactNode {
  const vectorSize = vectorSizeOverride ? vectorSizeOverride : H9n[size];
  const svg = (
    <svg
      width={vectorSize}
      height={vectorSize}
      viewBox={viewBox}
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      style={{ flexShrink: 0 }}
      className={className}
      aria-label={alt}
      aria-hidden={!alt}
    >
      {children}
    </svg>
  );
  if (vectorSizeOverride) return svg;
  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {svg}
    </div>
  );
}

export interface WorktreeIconProps {
  size?: number;
  vectorSizeOverride?: number;
  className?: string;
  alt?: string;
  viewBox?: string;
}

/** wIe @270188-270194 —— worktree 分支图标(三圆两线) */
export function WorktreeIcon(props: WorktreeIconProps): ReactNode {
  return (
    <Fe {...props}>
      <path d="M14 3C15.1046 3 16 3.89543 16 5C16 5.93162 15.3622 6.71129 14.5 6.93359V8C14.5 9.38071 13.3807 10.5 12 10.5H6.5V13.0654C7.36232 13.2877 8 14.0683 8 15C8 16.1046 7.10457 17 6 17C4.89543 17 4 16.1046 4 15C4 14.0683 4.63768 13.2877 5.5 13.0654V6.93359C4.6378 6.71129 4 5.93162 4 5C4 3.89543 4.89543 3 6 3C7.10457 3 8 3.89543 8 5C8 5.93162 7.3622 6.71129 6.5 6.93359V9.5H12C12.8284 9.5 13.5 8.82843 13.5 8V6.93359C12.6378 6.71129 12 5.93162 12 5C12 3.89543 12.8954 3 14 3ZM6 14C5.44772 14 5 14.4477 5 15C5 15.5523 5.44772 16 6 16C6.55228 16 7 15.5523 7 15C7 14.4477 6.55228 14 6 14ZM6 4C5.44772 4 5 4.44772 5 5C5 5.55228 5.44772 6 6 6C6.55228 6 7 5.55228 7 5C7 4.44772 6.55228 4 6 4ZM14 4C13.4477 4 13 4.44772 13 5C13 5.55228 13.4477 6 14 6C14.5523 6 15 5.55228 15 5C15 4.44772 14.5523 4 14 4Z" />
    </Fe>
  );
}
