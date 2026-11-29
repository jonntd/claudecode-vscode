/**
 * components/recovered/gy.tsx —— 横幅条基组件(1:1 还原)。
 *
 * 原始符号(pretty.js 行号):
 *   ATe @290935  样式映射 { banner, closeButton }("…_88YE4g")
 *                —— styles.ts 未收录该 hash,字面内联;SmallComponents.tsx:770
 *                已有逐字相同导出副本 styles88YE4g(集成时统一去重)。
 *   gy @290936-290956  横幅条基组件:sMt @290957-290975 / LPt @295279-295291 /
 *                TPt @295338-295358 等横幅(浏览器连接条 / Remote Control 错误条 /
 *                用量警告条)的公共底座。
 *   eu @254951   关闭 X 图标别名(eu = Gxn = Vt(Kxn);Kxn 为 Heroicons
 *                X-mark 20×20 @254930-254951)—— SmallComponents.tsx:164-183
 *                已有逐字导出副本 CloseIcon(注释"原 Kxn → eu"),集成时去重。
 *                本文件自带完整定义:经 ../SmallComponents 导入会把 placeholders.tsx
 *                的待接线自导入环(@4110-4130,集成前暂无对应导出)拖进打包,
 *                致测试无法独立运行;故按依赖转写规则内联。
 *
 * 原版字面语义:
 *   - 根 div.banner_88YE4g,属性 data-color=color(缺省 "normal" @290937;
 *     调用点取值 "normal"/"error"/"warning")。
 *   - children 先渲染,关闭按钮在后(原 children: [t, m("button", …)]
 *     @290945-290954,即 k/jsxs + m/jsx)。
 *   - 关闭按钮:closeButton_88YE4g,onClick 直传 onClose(事件对象原样给回),
 *     aria-label 与 title 同为 closeTooltip(缺省 "Close" @290940);
 *     唯一子元素是 12×12 的 eu 图标。
 *   - 原版按钮无 type 属性,本转写保持一致。
 */

import { forwardRef } from "react";
import type { MouseEvent as ReactMouseEvent, ReactElement, ReactNode, SVGProps } from "react";

/** Banner 样式映射(原 ATe @290935,逐字)// 与 SmallComponents.tsx styles88YE4g 可能重复,集成时去重 */
const ATe = {
  banner: "banner_88YE4g",
  closeButton: "closeButton_88YE4g",
} as const;

/** eu 图标 props(与 SmallComponents.tsx MiniIconProps @110 同形) */
type EuProps = SVGProps<SVGSVGElement> & { title?: string; titleId?: string };

/** 关闭 X 图标(原 eu = Gxn = Vt(Kxn) @254951;函数体逐字来自 Kxn @254930-254951)// 与 SmallComponents.tsx CloseIcon 可能重复,集成时去重 */
export const eu = forwardRef<SVGSVGElement, EuProps>(function eu(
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
      <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
    </svg>
  );
});

export interface GyProps {
  /** data-color 属性值(原 e = "normal";调用点见 "normal"/"error"/"warning") */
  color?: string;
  /** 横幅内容(原 t;字符串或 span 等) */
  children?: ReactNode;
  /** 关闭回调(原 n;onClick 直传,回调收点击事件对象) */
  onClose?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** 关闭按钮的 aria-label 与 title 文案(原 i = "Close") */
  closeTooltip?: string;
}

/* JSX 用大写别名(JSX 中小写开头标识符会被当作内建元素;与 placeholders.tsx:4134 同法) */
const Eu = eu;

/** 横幅条基组件(原 gy @290936-290956):内容 + 右侧 12px 关闭按钮 */
export function gy({
  color = "normal", // 原 e
  children, // 原 t
  onClose, // 原 n
  closeTooltip = "Close", // 原 i
}: GyProps): ReactElement {
  return (
    <div className={ATe.banner} data-color={color}>
      {children}
      <button
        className={ATe.closeButton}
        onClick={onClose}
        aria-label={closeTooltip}
        title={closeTooltip}
      >
        <Eu width={12} height={12} />
      </button>
    </div>
  );
}
