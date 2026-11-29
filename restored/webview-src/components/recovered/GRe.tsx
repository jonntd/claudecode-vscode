/**
 * GRe —— "Teleported from web" 分隔横幅（teleport 家族收尾件；新缺口 5）。
 *
 * 原始符号（pretty.js 行号）：
 *   GRe @303301-303355  无 hook 纯函数；props {branch, skippedBranch,
 *                       branchCheckoutFailed, onCheckout}；Ag.container 根 →
 *                       divider[line + pill("Teleported from web" + branch 药丸) + line]；
 *                       skippedBranch → warningBanner[⚠ + (failed ? "Branch checkout
 *                       failed: " : "Branch checkout skipped: ") + code.warningBranchPill
 *                       + (!failed && onCheckout → button.checkoutButton "Checkout")]
 *   Ag @303294-303305   样式模块 container_LBSAWQ 全 11 键（styles.ts:800-812
 *                       stylesLBSAWQ 已有全部键，src 全树此前 0 引用）
 *
 * 调用点（原体）：@304835-304843（focus 视图 xm 标记组尾，Fragment key `${vt}-tm`）
 *   与 @304897-304905（普通 $t 组边界 $e 分支）——props 名逐字保留。
 *
 * 无 hook 纯函数（无 Dt/无 G/无 At）——SSR 安全。
 */

import { createElement as m, Fragment as me } from "react";

/* 原版 k=createElement 双别名 */
const k = m;
import { stylesLBSAWQ as Ag } from "../../styles";

export function GRe({
  branch: e,
  skippedBranch: t,
  branchCheckoutFailed: n,
  onCheckout: i,
}: {
  branch: string | undefined;
  skippedBranch: string | undefined;
  branchCheckoutFailed: boolean | undefined;
  onCheckout: (() => void) | undefined;
}) {
  return k("div", {
    className: Ag.container,
    children: [
      k("div", {
        className: Ag.divider,
        children: [
          m("div", { className: Ag.line }),
          k("div", {
            className: Ag.pill,
            children: [
              m("span", {
                className: Ag.pillText,
                children: "Teleported from web",
              }),
              e && m("span", { className: Ag.branchPill, children: e }),
            ],
          }),
          m("div", { className: Ag.line }),
        ],
      }),
      t &&
        k("div", {
          className: Ag.warningBanner,
          children: [
            m("span", { className: Ag.warningIcon, children: "⚠" }),
            k("span", {
              className: Ag.warningText,
              children: [
                n ? "Branch checkout failed: " : "Branch checkout skipped: ",
                m("code", { className: Ag.warningBranchPill, children: t }),
              ],
            }),
            !n &&
              i &&
              m("button", {
                className: Ag.checkoutButton,
                onClick: i,
                children: "Checkout",
              }),
          ],
        }),
    ],
  });
}
