/**
 * components/recovered/r7e.tsx —— fastMode 火花(bolt)图标(1:1 还原)。
 *
 * 原始符号(restored/webview/index.pretty.js):
 *   Txn @254698-254718  渲染函数:forwardRef 渲染 20×20 svg
 *                       (Heroicons v2 mini bolt:path d 逐字机器提取,未手抄)
 *   Rxn @254719         Vt(Txn);Vt @146 = forwardRef
 *                       ($$typeof: Symbol.for("react.forward_ref") @194)
 *   r7e @254720         对外别名(r7e = Rxn = Vt(Txn))
 *
 * 调用点:@297116 —— 输入框 fastMode 火花:m(r7e, { className: as.sparkIcon })
 *   (仅传 className,经 rest 透传到 svg;不传 title/titleId)。
 *   Ke = createElement(react-jsx 运行时等价)。
 *
 * 逐字语义:base 属性先于 rest 展开(Object.assign(base, n)),因此
 *   title/titleId 之外的一切 props(含 className)覆盖 base 属性;
 *   children 顺序为 [title(title 存在时), path]。
 */

import { forwardRef } from "react";
import type { ReactElement, SVGProps } from "react";

/** 图标 props(原 { title: e, titleId: t, ...n };n 为其余 SVG 属性) */
export type R7eProps = SVGProps<SVGSVGElement> & { title?: string; titleId?: string };

/** fastMode 火花图标(原 Txn @254698-254718;别名链 r7e = Rxn = Vt(Txn) @254719-254720) */
export const r7e = forwardRef<SVGSVGElement, R7eProps>(function Txn(
  { title, titleId, ...n },
  i,
): ReactElement {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={i}
      aria-labelledby={titleId}
      {...n}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path d="M11.983 1.907a.75.75 0 0 0-1.292-.657l-8.5 9.5A.75.75 0 0 0 2.75 12h6.572l-1.305 6.093a.75.75 0 0 0 1.292.657l8.5-9.5A.75.75 0 0 0 17.25 8h-6.572l1.305-6.093Z" />
    </svg>
  );
});
