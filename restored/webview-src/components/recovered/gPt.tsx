/**
 * components/recovered/gPt.tsx —— Jupyter MCP 横幅(1:1 还原)。
 *
 * 原始符号(pretty.js 行号):
 *   lU @294819-294824  gPt 专属 CSS module 类映射 { banner/text/connectButton/
 *                      closeButton: "…_qR_Jng" }(index.css 四条规则均存在:
 *                      .banner_qR_Jng{background:#3f2a1f;border:1px solid #f37726;
 *                      border-radius:8px 8px 0 0;…} 等)。
 *   gPt @294825-294877 function gPt({ state, onConnect, onDisconnect,
 *                      otherPopupsVisible }) —— Jupyter MCP 横幅(函数体 53 行;
 *                      任务锚点标 294825-294878,294878 为其后的 Ae();)。
 *
 * 调用点(pretty.js:297064-297083):
 *   m(gPt, { state: t.jupyterMcpState.value, onConnect: () => t.enableJupyterMcp(),
 *     onDisconnect: () => t.disableJupyterMcp(), otherPopupsVisible: … })
 *   —— state 由 webview 侧 jupyterMcpState(pretty.js:195175-195179)提供,
 *   无频道时缺省 { status: "inactive" };host 侧(src/controller/channel.ts)
 *   3356 设 { status: "active" } / 3362 设 { status: "error", error: message } /
 *   3331-3338 设 { status: "available", notebookCount, isActiveEditorNotebook }。
 *
 * 原版字面语义:
 *   - otherPopupsVisible(原 i)为真 → 整体返回 null(横幅避让弹窗);
 *   - status 非 available/active/error(inactive 等)→ null;
 *   - available 且 !isActiveEditorNotebook(当前编辑器非 notebook)→ null;
 *   - 文案:available → notebookCount===1 ? "Jupyter notebook detected"
 *     : `${notebookCount} Jupyter notebooks detected`;active → "Notebook connected";
 *     error → `Notebook error: ${error}`;default → ""(前置收窄后不可达,原样保留);
 *   - 按钮:available/error → connectButton_qR_Jng,onClick 直传 onConnect,
 *     type:"button",文案 error ? "Retry" : "Connect";active → closeButton_qR_Jng,
 *     onClick 直传 onDisconnect,type:"button",aria-label 与 title 同为
 *     "Disconnect notebook",唯一子元素 12×12 eu(XMark)图标;
 *   - 根 div.banner_qR_Jng,data-state=status;children 先 span.text 后按钮。
 * hooks 语义:m/jsx、k/jsxs(react automatic runtime 等价,pretty.js:254980-254981)。
 */

import type { ReactElement, ReactNode } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";

import { eu } from "./gy";

/** Jupyter MCP 状态联合(原版无显式类型;按 host 端 channel.ts 写入形状钉死) */
export type JupyterMcpBannerState =
  | { status: "inactive" }
  | { status: "available"; notebookCount: number; isActiveEditorNotebook: boolean }
  | { status: "active" }
  | { status: "error"; error: string };

export interface GptProps {
  /** Jupyter MCP 状态(原 e;jupyterMcpState.value) */
  state: JupyterMcpBannerState;
  /** 连接回调(原 t;onClick 直传,回调收点击事件对象) */
  onConnect: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** 断开回调(原 n;onClick 直传,回调收点击事件对象) */
  onDisconnect: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** 有其他弹窗可见时横幅整体避让(原 i) */
  otherPopupsVisible: boolean;
}

/** lU @294819-294824 —— gPt 专属类映射(逐字) */
const lU = {
  banner: "banner_qR_Jng",
  text: "text_qR_Jng",
  connectButton: "connectButton_qR_Jng",
  closeButton: "closeButton_qR_Jng",
} as const;

/* JSX 用大写别名(JSX 中小写开头标识符会被当作内建元素;与 gy.tsx 同法) */
const Eu = eu;

/** gPt @294825-294878 —— Jupyter MCP 横幅 */
export function gPt({
  state, // 原 e
  onConnect, // 原 t
  onDisconnect, // 原 n
  otherPopupsVisible, // 原 i
}: GptProps): ReactElement | null {
  if (otherPopupsVisible) return null;
  if (state.status !== "available" && state.status !== "active" && state.status !== "error")
    return null;
  if (state.status === "available" && !state.isActiveEditorNotebook) return null;

  const text = (): ReactNode => {
    switch (state.status) {
      case "available":
        return state.notebookCount === 1
          ? "Jupyter notebook detected"
          : `${state.notebookCount} Jupyter notebooks detected`;
      case "active":
        return "Notebook connected";
      case "error":
        return `Notebook error: ${state.error}`;
      default:
        return "";
    }
  };

  const button = (): ReactElement | null => {
    switch (state.status) {
      case "available":
      case "error":
        return (
          <button className={lU.connectButton} onClick={onConnect} type="button">
            {state.status === "error" ? "Retry" : "Connect"}
          </button>
        );
      case "active":
        return (
          <button
            className={lU.closeButton}
            onClick={onDisconnect}
            type="button"
            aria-label="Disconnect notebook"
            title="Disconnect notebook"
          >
            <Eu width={12} height={12} />
          </button>
        );
      default:
        return null;
    }
  };

  return (
    <div className={lU.banner} data-state={state.status}>
      <span className={lU.text}>{text()}</span>
      {button()}
    </div>
  );
}
