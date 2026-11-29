/**
 * components/recovered/yPt.tsx —— 录音音量波形(占位转写)。
 *
 * 原始符号(pretty.js 行号):
 *   yPt @294888-294913 function yPt({ level: e })
 *   (任务锚点标 294888-294915;294914-294915 为其后的 Ae() @188 [jsx runtime
 *   懒初始化,Symbol.for("react.element") 族] 与 jg() @8900 [react-dom
 *   checkDCE 初始化],打包基础设施,不属于组件语义,不转写;与 xPt.tsx 同注)
 *
 * ⚠️ 麦克风组件,双层禁用纪律(同 xPt 处理):仅保留占位,不还原功能。
 *   占位形态 = 原版 level 恒为 0 的渲染(未录音/电平复位态):
 *   原版 196644/196673/196686 停止录音时 `speechAudioLevel.value = 0` 复位,
 *   还原树 store.ts:1376 `speechAudioLevel: { value: 0 }`(静态对象)同值;
 *   三柱恒为最小高度 vPt=4、垂直居中 y=8,即静态平波波形。
 *   不消费 level(不读 .value → useSignals 不建立任何订阅,无响应式行为);
 *   不引入原版没有的行为。
 *
 * 原版语义(未还原,仅钉档;逐字提取自 pretty.js 294879-294913):
 *   - bPt @294879 = { bars: "bars_ggD7EQ" }(CSS module;index.original.css:
 *     .bars_ggD7EQ{display:block;overflow:visible} 与
 *     .bars_ggD7EQ rect{transition:height 90ms ease-out,y 90ms ease-out});
 *   - 常量组 @294880-294887:AA=20(svg 边长)、fle=4(柱宽)、_Pt=4(柱距)、
 *     vPt=4(柱最小高)、zMn=16(柱最大高)、dRe=[0.6,1,0.75](三柱高度系数,
 *     中柱满高)、HMn = 3*4+2*4 = 20(柱区总宽)、WMn = (20-20)/2 = 0(柱区起点);
 *   - Dt() @294889:useSignals 信号自动订阅(@177858 → VMe,渲染期捕获);
 *   - let t = e.value @294890:level 信号当前值(录音电平 0..1);
 *   - m("svg", { width: AA, height: AA, viewBox: `0 0 ${AA} ${AA}`,
 *     className: bPt.bars, "aria-hidden": "true", children: dRe.map(...) });
 *   - 每柱 o = vPt + (zMn - vPt) * t * n @294893;
 *   - rect @294896-294906:x = WMn + i*(fle+_Pt),y = (AA-o)/2(垂直居中),
 *     width = fle,height = o,rx = fle/2,fill = "currentColor",key = i
 *     (原 m("rect", {...}, i) 第三参 i)。
 *   (m = kkt @254960,react automatic runtime;JSX 与原版两参 createElement 等价)
 *
 * 调用点(pretty.js:297289,录音态 I 门内;297270 起为 mic 按钮树,
 * i.speechToTextEnabled 门,xPt 容器内):
 *   I && m(yPt, { level: t.speechAudioLevel })
 *   —— level = 会话 store 的 speechAudioLevel 信号(原 Le(0) @194897;
 *   196650 录音中按回调写入 r)。
 *
 * 集成:placeholders.tsx:4128 / ChatComposer.tsx:4123 现从 "./placeholders"
 * 占位导入 yPt @294888(未实现);集成统一改指本文件(本文件不改既有文件)。
 */

import type { ReactElement } from "react";
import { useSignals } from "../../store";

/** YPtProps —— 原 { level: e } @294888 解构;level 为音量信号对象
 * (原 @preact/signals Signal<number>,Le(0) @194897;还原树 store.ts:1376
 * 以静态 { value: 0 } 占位,ChatComposer.tsx:374 类型标 unknown)。
 * 结构类型 { value: number } 两者皆兼容;禁用纪律下不消费。 */
export interface YPtProps {
  /** 录音音量信号(原 e;0..1 电平;占位不读 .value) */
  level: { value: number };
}

/** 原 bPt @294879 —— CSS module(index.css),值逐字 */
const bPt = { bars: "bars_ggD7EQ" } as const;

/** 原 AA @294880 —— svg 边长 px */
const AA = 20;
/** 原 fle @294881 —— 单柱宽 px */
const fle = 4;
/** 原 _Pt @294882 —— 柱间距 px */
const _Pt = 4;
/** 原 vPt @294883 —— 柱最小高度 px(level=0 下限) */
const vPt = 4;
/** 原 zMn @294884 —— 柱最大高度 px */
const zMn = 16;
/** 原 dRe @294885 —— 三柱高度系数(中柱满高) */
const dRe = [0.6, 1, 0.75];
/** 原 HMn @294886 —— 柱区总宽 = 3*4 + 2*4 = 20(公式逐字) */
const HMn = dRe.length * fle + (dRe.length - 1) * _Pt;
/** 原 WMn @294887 —— 柱区起点 x = (20-20)/2 = 0(公式逐字) */
const WMn = (AA - HMn) / 2;

/**
 * yPt @294888 —— 录音音量波形(占位:level 恒按 0,三柱平波)。
 */
export function yPt({ level }: YPtProps): ReactElement {
  useSignals(); // 原 Dt() @294889 —— 信号自动订阅(hook 顺序保持);禁用纪律下不读 level.value,无订阅建立
  const t = 0; // 原 t = e.value @294890 —— 禁用纪律下恒按 0(level 未消费;未录音/电平复位态)
  return (
    <svg
      width={AA}
      height={AA}
      viewBox={`0 0 ${AA} ${AA}`}
      className={bPt.bars}
      aria-hidden="true"
    >
      {dRe.map((n, i) => {
        const o = vPt + (zMn - vPt) * t * n; // 原 294893 柱高公式逐字
        return (
          <rect
            key={i} // 原 m("rect", {...}, i) 第三参 i @294907
            x={WMn + i * (fle + _Pt)}
            y={(AA - o) / 2}
            width={fle}
            height={o}
            rx={fle / 2}
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}
