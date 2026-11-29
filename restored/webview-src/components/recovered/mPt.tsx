/**
 * components/recovered/mPt.tsx —— 麦克风图标(1:1 转写)。
 *
 * 原始符号(pretty.js 行号):
 *   mPt @294805-294818 function mPt({ className: e })
 *   (任务锚点标 294805-294818,与 grep 实际吻合:294805 函数头,294818 收尾;
 *   其后 294819 起为 var lU 类名表,不属于本符号)
 *
 * ⚠️ 麦克风组件(语音输入族,同 xPt 处理标注):
 *   本符号为纯静态图标 —— 无 state/无 effect/无 signal/无事件回调,原版行为
 *   就是渲染该 SVG,不存在可"禁用"的动态行为(与 xPt.tsx 的观测器、yPt.tsx
 *   的电平信号不同)。因此完整逐字转写即其禁用形态:不消费任何输入状态、
 *   不引入原版没有的行为(与 xPt.tsx/yPt.tsx 占位纪律同一原则)。
 *
 * 原版语义(逐字提取自 pretty.js 294805-294818):
 *   - 解构 { className: e },唯一 prop;
 *   - m("svg", { width: "20", height: "20", viewBox: "0 0 20 20",
 *     fill: "none", xmlns: "http://www.w3.org/2000/svg", className: e,
 *     children: m("path", { d: "…968 字符…", fill: "currentColor" }) });
 *     宽高/viewBox/fill/xmlns 均为字符串字面量,顺序同原版;
 *   - path d @294814 逐字快照(968 字符,机器提取,禁止手抄);
 *   (m = kkt @254960-254981,react automatic runtime,JSX 产物与原版两参
 *   createElement 等价)
 *
 * 调用点(pretty.js:297292,唯一引用):
 *   m("span", { className: as.micIconPuck, children: m(mPt, { className: as.micIcon }) })
 *   —— 位于 mic 按钮 @297278(type="button",disabled=i.speechToTextMicDenied,
 *   aria-label 按 登录/拒绝/录音态切换)内、xPt 定位容器 @297270 内,
 *   整树由 `i.speechToTextEnabled &&` 门控。
 *   as.micIcon = "micIcon_cKsPxg" @295310;index.original.css:
 *   .micIcon_cKsPxg{flex-shrink:0;width:16px;height:16px}
 *   (svg 字面 width/height=20 被 CSS 收到 16×16;fill=currentColor 继承
 *   .micIconPuck 的 --app-button-foreground)。
 *
 * 集成:placeholders.tsx:4129 / ChatComposer.tsx:4124 现从 "./placeholders"
 * 占位导入 mPt @294805(注释即标 "麦克风图标",const MPtIcon = mPt);
 * 集成统一改指本文件(本文件不改既有文件)。
 */

import type { ReactElement } from "react";

export interface MPtProps {
  /** 图标类名(原 e;调用点传 as.micIcon = "micIcon_cKsPxg") */
  className?: string;
}

/** 原 path d @294814 —— 968 字符,机器提取自 pretty.js(禁止手抄) */
export const MPtPath =
  "M15.5 7.90039C15.8314 7.90039 16.0996 8.16863 16.0996 8.5V9C16.0996 12.1666 13.687 14.7681 10.5996 15.0693V16.9004H13.5C13.8314 16.9004 14.0996 17.1686 14.0996 17.5C14.0996 17.8314 13.8314 18.0996 13.5 18.0996H6.5C6.16863 18.0996 5.90039 17.8314 5.90039 17.5C5.90039 17.1686 6.16863 16.9004 6.5 16.9004H9.40039V15.0693C6.31298 14.7681 3.90039 12.1666 3.90039 9V8.5C3.90039 8.16863 4.16863 7.90039 4.5 7.90039C4.83137 7.90039 5.09961 8.16863 5.09961 8.5V9C5.09961 11.7062 7.2938 13.9004 10 13.9004C12.7062 13.9004 14.9004 11.7062 14.9004 9V8.5C14.9004 8.16863 15.1686 7.90039 15.5 7.90039ZM10 1.40039C11.7121 1.40039 13.0996 2.78792 13.0996 4.5V9C13.0996 10.7121 11.7121 12.0996 10 12.0996C8.28792 12.0996 6.90039 10.7121 6.90039 9V4.5C6.90039 2.78792 8.28792 1.40039 10 1.40039ZM10 2.59961C8.95066 2.59961 8.09961 3.45066 8.09961 4.5V9C8.09961 10.0493 8.95066 10.9004 10 10.9004C11.0493 10.9004 11.9004 10.0493 11.9004 9V4.5C11.9004 3.45066 11.0493 2.59961 10 2.59961Z";

/**
 * mPt @294805 —— 麦克风图标(20×20 svg,单 path,fill=currentColor)。
 */
export function mPt({ className }: MPtProps): ReactElement {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path d={MPtPath} fill="currentColor" />
    </svg>
  );
}
