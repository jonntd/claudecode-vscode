/**
 * components/recovered/DMt.tsx —— Debugger MCP 横幅(1:1 还原)。
 *
 * 原始符号(restored/webview/index.pretty.js 行号):
 *   sle @292447-292451  DMt 专属 CSS module 类映射 { banner/text/helpButton:
 *                       "…_Y2riFA" }(styles.ts:1254-1257 已有逐字副本
 *                       stylesY2riFA,index.css 三条规则均在;为与同族
 *                       gPt.tsx 保持自包含,本文件内联,集成时统一去重)。
 *   DMt @292452-292478  function DMt({ state, onAskForHelp,
 *                       otherPopupsVisible }) —— Debugger MCP 横幅
 *                       (锚点区间 292452-292479 的尾行 292479 是模块级
 *                       `Ae();`,即 esbuild react 模块懒初始化调用
 *                       (var Ae = A(() => …) @188),非组件行为,不转写)。
 *
 * 调用点(pretty.js:297050-297062):
 *   m(DMt, { state: t.debuggerMcpState.value,
 *     onAskForHelp: () => { t.askDebuggerHelp(); },
 *     otherPopupsVisible: … || t.chromeMcpState.value.status !== "disconnected" })
 *   —— state 由 webview 侧 debuggerMcpState(pretty.js:195169-195172)提供,
 *   无频道时缺省 { status: "inactive" };host 侧(extension.js)仅写
 *   { status: "active" } / { status: "error", error: string(= Error.message
 *   或 "Unknown error") } / { status: "inactive" }。
 *
 * 原版字面语义:
 *   - otherPopupsVisible(原 n)为真 → 整体返回 null(横幅避让弹窗);
 *   - status 非 active/error(inactive 等)→ null;
 *   - 文案:active → "Debugger connected";error → `Debugger error: ${error}`;
 *     default → ""(前置收窄后不可达,原样保留);
 *   - 按钮:helpButton_Y2riFA,onClick 直传 onAskForHelp(原 t),type:"button",
 *     文案 "Ask Claude for help";原版无 aria-label/title,无子元素;
 *   - 根 div.banner_Y2riFA,data-state=status;children 先 span.text 后按钮。
 * hooks 语义:m/jsx、k/jsxs(react automatic runtime 等价,pretty.js:254980-254981)。
 */

import type { MouseEvent as ReactMouseEvent, ReactElement, ReactNode } from "react";

/** Debugger MCP 状态联合(原版无显式类型;按 host 端写入形状钉死) */
export type DebuggerMcpBannerState =
  | { status: "inactive" }
  | { status: "active" }
  | { status: "error"; error: string };

export interface DMtProps {
  /** Debugger MCP 状态(原 e;debuggerMcpState.value) */
  state: DebuggerMcpBannerState;
  /** 求助回调(原 t;onClick 直传,回调收点击事件对象) */
  onAskForHelp: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** 有其他弹窗可见时横幅整体避让(原 n) */
  otherPopupsVisible: boolean;
}

/** sle @292447-292451 —— DMt 专属类映射(逐字)// 与 styles.ts:1254-1257 stylesY2riFA 逐字相同,集成时去重 */
const sle = {
  banner: "banner_Y2riFA",
  text: "text_Y2riFA",
  helpButton: "helpButton_Y2riFA",
} as const;

/** DMt @292452-292478 —— Debugger MCP 横幅 */
export function DMt({
  state, // 原 e
  onAskForHelp, // 原 t
  otherPopupsVisible, // 原 n
}: DMtProps): ReactElement | null {
  if (otherPopupsVisible) return null;
  if (state.status !== "active" && state.status !== "error") return null;

  const text = (): ReactNode => {
    switch (state.status) {
      case "active":
        return "Debugger connected";
      case "error":
        return `Debugger error: ${state.error}`;
      default:
        return "";
    }
  };

  return (
    <div className={sle.banner} data-state={state.status}>
      <span className={sle.text}>{text()}</span>
      <button className={sle.helpButton} onClick={onAskForHelp} type="button">
        Ask Claude for help
      </button>
    </div>
  );
}
