/**
 * components/recovered/Popover.tsx —— 锚定弹层(1:1 还原)。
 *
 * 原始符号(pretty.js 行号):
 *   rAe @308791-308846  function rAe({ anchorRef: e, onClose: t, children: n, width: i = 360 })
 *   Ale @308786-308790  样式映射 { tooltip, arrow, arrowInner }("…_nZQ2Vw")
 *                       —— styles.ts 已收录同名导出 stylesnZQ2Vw(逐字一致),直接导入。
 *
 * 行为(原版字面语义;调用点 @309272 width 默认 / @309286 width: 320):
 *   - 定位 effect 依赖 [anchorRef]:锚点缺失直接 return(不监听 resize、不定位);
 *     否则立即定位一次并监听 window resize:
 *       top   = rect.bottom + 8
 *       right = window.innerWidth - rect.right - rect.width / 2
 *     (原版公式照抄,含右式的几何写法,不"顺手修好"。)
 *   - 关闭 effect 依赖 [anchorRef, onClose]:无论锚点是否缺失,均无条件挂
 *     document mousedown/keydown 监听 —— mousedown 需同时满足"弹层外且锚点外"
 *     才 mm(事件对象) + onClose;Escape 键无条件 onClose(原版不 preventDefault,
 *     与 gEt ContextMenu 的 Esc 分支不同)。
 *   - 位置未算出(r 为 null)→ 渲染 null;否则渲染 tooltip 容器:
 *     arrow / arrowInner 两个装饰 div + children,style 带 maxWidth: "85vw"。
 *
 * mm 是 bundle 级共享函数(@266243,以事件对象为键写入 fEt WeakSet;读方 mEt
 * 在其他模块)。与 MessageRow.tsx:3554 / SmallComponents.tsx:248 同法,本文件
 * 保留私有副本(模块间共享标记的读方在原 bundle 属其他符号,集成时统一去重)。
 */

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { stylesnZQ2Vw } from "../../styles";

/** 弹层定位状态(原 let [r, s] = B(null)) */
interface PopoverPosition {
  top: number;
  right: number;
}

export interface PopoverProps {
  /** 锚点元素 ref(原 e;定位与外点判定的基准,原版仅读 .current) */
  anchorRef: RefObject<HTMLElement | null>;
  /** 关闭回调(原 t;外点 mousedown / Escape 键) */
  onClose: () => void;
  /** 弹层内容(原 n) */
  children?: ReactNode;
  /** 弹层宽度,默认 360(原 i = 360) */
  width?: number;
}

const Ale = stylesnZQ2Vw; // 原 Ale @308786-308790 —— tooltip/arrow/arrowInner("…_nZQ2Vw")

// 与 MessageRow.tsx / SmallComponents.tsx 的 fEt 副本可能重复,集成时去重
// (原 mm @266243:事件对象为键的 bundle 级标记,写方见本文件,读方 mEt 在别处)
const fEt = new WeakSet<object>();
function mm(event: MouseEvent): void {
  fEt.add(event);
}

/** 锚定弹层(原 rAe):锚点下方水平居中弹出,外点/Esc 关闭 */
export function Popover({
  anchorRef,
  onClose,
  children,
  width = 360,
}: PopoverProps) {
  const o = useRef<HTMLDivElement | null>(null); // 原 let o = G(null)
  const [r, s] = useState<PopoverPosition | null>(null); // 原 [r, s] = B(null)

  // 原 Z(…, [e]) —— 定位 + resize 重算
  useEffect(() => {
    if (!anchorRef.current) return;
    function position() {
      if (!anchorRef.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      s({
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right - rect.width / 2,
      });
    }
    position();
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [anchorRef]);

  // 原 Z(…, [e, t]) —— 外点关闭 + Esc 关闭(无条件挂监听)
  useEffect(() => {
    function handleMouseDown(c: MouseEvent) {
      if (
        o.current &&
        !o.current.contains(c.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(c.target as Node)
      ) {
        mm(c);
        onClose();
      }
    }
    function handleKeyDown(c: KeyboardEvent) {
      if (c.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [anchorRef, onClose]);

  if (!r) return null;
  return (
    <div
      ref={o}
      className={Ale.tooltip}
      style={{ top: r?.top, right: r?.right, width, maxWidth: "85vw" }}
    >
      <div className={Ale.arrow} />
      <div className={Ale.arrowInner} />
      {children}
    </div>
  );
}
