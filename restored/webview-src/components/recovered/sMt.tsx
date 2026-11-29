/**
 * components/recovered/sMt.tsx —— Chrome MCP 横幅(1:1 还原)。
 *
 * 原始符号(restored/webview/index.pretty.js 行号):
 *   sMt @290957-290977  function sMt({ state, onClose, otherPopupsVisible })
 *                       —— Chrome in Chrome MCP 连接状态横幅。
 *
 * 调用点(pretty.js:297041-297049):
 *   t.chromeMcpState.value.status !== "disconnected" &&
 *     m(sMt, { state: t.chromeMcpState.value,
 *       onClose: () => { t.disableChromeMcp(); },
 *       otherPopupsVisible: !!Ue || zn !== void 0 || te || X || q || at })
 *   —— state 由 store 侧 chromeMcpState(pretty.js:195163-195168)提供,
 *   无频道时缺省 { status: "disconnected" }(挂载前已被调用点排除,组件
 *   自身不过滤 disconnected,default 分支文案 "" 原样保留);host 侧
 *   (extension.js)仅写 { status: "connecting" } / { status: "connected" }
 *   / { status: "connected", noBrowsers: true } / { status: "error",
 *   error: string } / { status: "disconnected" }(extension.js 内
 *   chromeMcpState={...} 五处赋值逐字核对)。
 *
 * 原版字面语义:
 *   - otherPopupsVisible(原 n)为真 → 整体返回 null(横幅避让弹窗,@290958);
 *   - 文案(@290959-290970):connecting → "Connecting to browser…"
 *     (省略号为 U+2026,hexdump 核对 e2 80 a6);connected → e.noBrowsers
 *     真则 cTe([])(恒走 length===0 分支,即 "No browsers are connected…"
 *     全句)否则 "Browser connected";error → `Browser error: ${error}`;
 *     default → "";
 *   - 底座 gy @290971-290976:color = status==="error" ? "error" : "normal",
 *     onClose 直传 t,closeTooltip 固定 "Disconnect browser";
 *   - 文案 i 为惰性函数原样保留(原 let i = () => {…},渲染时调用 i())。
 * hooks 语义:m/jsx(react automatic runtime);gy 内部见 recovered/gy.tsx。
 */

import type { MouseEvent as ReactMouseEvent, ReactElement, ReactNode } from "react";

import type { ChromeBrowserInfo } from "../ChromeDialog";

import { gy } from "./gy";

/* JSX 用大写别名(JSX 中小写开头标识符会被当作内建元素;与 placeholders.tsx:4113 同法) */
const Gy = gy;

/** Chrome MCP 状态联合(原版无显式类型;按 host 端写入形状钉死,见文件头) */
export type ChromeMcpBannerState =
  | { status: "disconnected" }
  | { status: "connecting" }
  | { status: "connected"; noBrowsers?: boolean }
  | { status: "error"; error: string };

export interface SMtProps {
  /** Chrome MCP 状态(原 e;chromeMcpState.value) */
  state: ChromeMcpBannerState;
  /** 断开回调(原 t;调用点接 disableChromeMcp;onClick 直传,回调收点击事件对象) */
  onClose: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** 有其他弹窗可见时横幅整体避让(原 n) */
  otherPopupsVisible: boolean;
}

/**
 * cTe @285815-285821 —— 浏览器数量 → 列表提示文案(逐字;sMt @290964 以 cTe([])
 * 调用)// 与 ChromeDialog.tsx:246-253 的私有 cTe(ChromeBrowserInfo[])逐字相同
 * (其头注释误记 @285896,实为 285815-285821),集成时去重;ChromeBrowserInfo
 * 形状复用其导出("../ChromeDialog",import type 零运行时边,不拖 placeholders
 * 自导入环)。
 */
export function cTe(browsers: ChromeBrowserInfo[]): string {
  if (browsers.length === 0)
    return "No browsers are connected. Open Chrome with the Claude extension and make sure you're signed in to the same claude.ai account.";
  return browsers.length === 1
    ? "One browser is connected:"
    : `Choose which browser to use (${browsers.length} connected):`;
}

/** sMt @290957-290977 —— Chrome MCP 横幅 */
export function sMt({
  state, // 原 e
  onClose, // 原 t
  otherPopupsVisible, // 原 n
}: SMtProps): ReactElement | null {
  if (otherPopupsVisible) return null;

  const text = (): ReactNode => {
    switch (state.status) {
      case "connecting":
        return "Connecting to browser…";
      case "connected":
        return state.noBrowsers ? cTe([]) : "Browser connected";
      case "error":
        return `Browser error: ${state.error}`;
      default:
        return "";
    }
  };

  return (
    <Gy
      color={state.status === "error" ? "error" : "normal"}
      onClose={onClose}
      closeTooltip="Disconnect browser"
    >
      {text()}
    </Gy>
  );
}
