/**
 * MilestoneToastPopover —— 里程碑完成 toast 弹层(1:1 转写)。
 *
 * 原版符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   rLt @273116-273157(锚点 273158 行尾的 Ae() 是 jsx runtime 懒初始化,
 *   打包基础设施,不属于组件语义,不转写)
 *
 * 用途:里程碑完成事件(原 Nse "claude-onboarding-milestone-completed",
 * 回调原 308896:vIt 求出 nextMilestone 后置 state,8s 自动清空)弹出的提示:
 *   - 左侧 clawd-with-grad-cap 毕业帽配图(assetUris 的 dark 变体,原 r @273123)
 *   - 中间 "You've <milestone.successTitle>!" 文案(原 273137)
 *   - nextMilestone 存在时渲染 "Learn your next skill →" 链接按钮(onLearnNext)
 *   - 右上 X 关闭按钮(eu=XMark,aria-label "Dismiss",onClose)
 *
 * 原版引用点(pretty.js):
 *   309290  m(rLt, { milestone: S.milestone, nextMilestone: S.nextMilestone,
 *           onLearnNext: …, onClose: …, assetUris: t.assetUris.value })
 *
 * 依赖(均已在既有文件还原,直接 import):
 *   Gw @273106-273115           → ../../styles 的 stylesWnmNMg(逐字一致)
 *   eu @254951(=Vt(Kxn),XMark)  → ../SmallComponents 的 CloseIcon(20×20 同 path)
 *   Milestone(e0 @5269316)      → ../Onboarding 导出的 Milestone 接口
 *
 * hooks 语义:k/m 同为 jsx 工厂(原 254980-254981:m = kkt, k = kkt),
 * JSX 为 react-jsx automatic runtime,渲染产物与原版两参 createElement 等价。
 */

import type { ReactNode } from "react";
import type { Milestone } from "../Onboarding";
import { stylesWnmNMg as Gw } from "../../styles";
import { CloseIcon } from "../SmallComponents";

export interface MilestoneToastPopoverProps {
  /** 已完成的里程碑(原 e)——文案取 successTitle */
  milestone: Milestone;
  /** 下一个未完成里程碑(原 t;null 时不渲染 Learn 链接) */
  nextMilestone: Milestone | null;
  /** "Learn your next skill →" 点击(原 n;原调用点:关 toast 开 tooltip) */
  onLearnNext: () => void;
  /** 关闭按钮(原 i;原调用点:清 toast state) */
  onClose: () => void;
  /** 资源 URI 表(原 o;key "clawd-with-grad-cap" 取 dark 变体,与 Onboarding 同型) */
  assetUris?: Record<string, { dark?: string } | undefined>;
}

/** rLt @273116-273157 —— 里程碑完成 toast 弹层 */
export function MilestoneToastPopover({
  milestone,
  nextMilestone,
  onLearnNext,
  onClose,
  assetUris,
}: MilestoneToastPopoverProps): ReactNode {
  /** 原 r @273123:毕业帽配图 dark 变体 */
  const gradCapSrc = assetUris?.["clawd-with-grad-cap"]?.dark;
  return (
    <div className={Gw.container}>
      {gradCapSrc && (
        <div className={Gw.icon}>
          <img src={gradCapSrc} alt="" className={Gw.iconImage} />
        </div>
      )}
      <div className={Gw.content}>
        <span className={Gw.title}>You've {milestone.successTitle}!</span>
        {nextMilestone && (
          <button className={Gw.link} onClick={onLearnNext} type="button">
            Learn your next skill →
          </button>
        )}
      </div>
      <button
        className={Gw.closeButton}
        onClick={onClose}
        type="button"
        aria-label="Dismiss"
      >
        <CloseIcon className={Gw.closeIcon} />
      </button>
    </div>
  );
}
