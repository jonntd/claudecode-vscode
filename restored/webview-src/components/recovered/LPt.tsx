/**
 * components/recovered/LPt.tsx —— Remote Control 错误横幅（1:1 还原）。
 *
 * 原体：index.pretty.js @295279-295291
 *   m(gy, { color: "error", onClose: t, closeTooltip: "Dismiss",
 *           children: k("span", { style: { minWidth: 0, overflowWrap: "anywhere" },
 *                                 children: ["Remote Control error: ", e.error] }) })
 *   双层门控原样：status !== "error" 或其它弹层可见时返回 null。
 *
 * 2026-12-05 从 components/placeholders.tsx 内联块迁出：placeholders 降为纯 barrel
 * （barrel 不得 import 任何组件实现，否则与 ChatComposer 形成模块初始化环），
 * 本文件成为 LPt 的唯一真身。
 */

import type { ReactNode } from "react";
import { gy as Gy } from "./gy";

/** Remote Control 状态（原 session.remoteControlState；与 recovered/fPt 的
 * FptRemoteControlState 同形：@195340 disconnected、@195337 connecting、
 * @196817 connected.sessionUrl、@196846 error+error）。 */
export type RemoteControlBannerState =
  | { status: "disconnected" }
  | { status: "connecting" }
  | { status: "connected"; sessionUrl?: string }
  | { status: "error"; error: string };

export interface LPtProps {
  state: RemoteControlBannerState;
  onClose: () => void;
  otherPopupsVisible: boolean;
}

export function LPt({ state, onClose, otherPopupsVisible }: LPtProps): ReactNode {
  if (state.status !== "error" || otherPopupsVisible) return null;
  return (
    <Gy color="error" onClose={onClose} closeTooltip="Dismiss">
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
        Remote Control error: {state.error}
      </span>
    </Gy>
  );
}
