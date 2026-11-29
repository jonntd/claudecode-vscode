/**
 * ZRe —— 波浪分隔条（1:1 转写；此前 MessageRow 仅 declare const 裸全局，
 * 构建产物 grep -c ZRe = 1（仅调用处），单行斜杠命令结果渲染即抛
 * ReferenceError、被 xR 错误边界（ContentBlock.tsx:350-366，failed→return null）
 * 静默吞掉、内容整条消失）。
 *
 * 原始符号（restored/webview/index.pretty.js 行号）：
 *   rC @303352-303360    样式模块 7 键全 _VBlAgQ 后缀（styles.ts:997 stylesVBlAgQ
 *                        逐字一致；构建 CSS 7 类齐全）
 *   oFn @303361          matchMedia 查询串 "(max-width: 330px)"
 *   ZRe @303362-303425   div.divider_VBlAgQ 内两个 span.wave_VBlAgQ 夹一个
 *                        span.label_VBlAgQ；openable 且未展开时挂 ResizeObserver
 *                        + matchMedia 测溢出（或窄屏 shortLabel 场景），溢出后
 *                        label 升级 role=button/tabIndex=0/aria-expanded/onClick/
 *                        onKeyDown（Enter|Space 翻转，d.repeat 忽略；文本选区非空
 *                        时点击不翻转——c）；shortLabel 且未展开时 children 分裂为
 *                        span.full_VBlAgQ（原文）+ span.short_VBlAgQ（短文案）
 *
 * 调用点：
 *   原 @305852 slashCommandResult 单行非 error 分支（MessageRow.tsx:4783 已逐字
 *   对齐原版，本轮仅替换 declare const → import）；
 *   原 @304740 日分隔 $u→L$e(Dg,·)→bj(Dg,·)（showMessageTimestamps 开启时回合组
 *   间插 ZRe）——store.ts:2076/2194 该配置当前硬编码 false、原版 @269919 为
 *   config 驱动，当前树不可达，接线不在本轮范围。
 *
 * hooks 语义（原 177-182 / 254979-254981）：
 *   G=useRef、B=useState、Z=useEffect、me=Fragment、m=k=createElement（同 GRe）。
 */

import {
  createElement as m,
  Fragment as me,
  useEffect as Z,
  useRef as G,
  useState as B,
} from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { stylesVBlAgQ as rC } from "../styles";

/* 原版 k=createElement 双别名（原 254980-254981：m = kkt, k = kkt） */
const k = m;

/* 原 oFn @303361 */
const oFn = "(max-width: 330px)";

/** 原 ZRe @303362-303425 */
export function ZRe({
  children: e,
  shortLabel: t,
  openable: n = false,
}: {
  children?: ReactNode;
  shortLabel?: string;
  openable?: boolean;
}): ReactNode {
  const i = G<HTMLSpanElement>(null),
    [o, r] = B(false),
    [s, a] = B(false),
    l = t !== void 0;
  Z(() => {
    const d = i.current;
    if (!n || o || d === null) return;
    const u = window.matchMedia(oFn),
      h = () => {
        const f = document.createRange();
        if (
          (f.selectNodeContents(d),
          (l && u.matches) ||
            f.getBoundingClientRect().width > d.getBoundingClientRect().width)
        )
          r(true);
      };
    h();
    const p = new ResizeObserver(h);
    return (
      p.observe(d),
      u.addEventListener("change", h),
      () => {
        (p.disconnect(), u.removeEventListener("change", h));
      }
    );
  }, [n, o, l]);
  const c = () => {
    if (window.getSelection()?.isCollapsed === false) return;
    a(!s);
  };
  return k("div", {
    className: rC.divider,
    children: [
      m("span", { className: rC.wave }),
      m("span", {
        ref: i,
        className: `${rC.label} ${o ? rC.openable : ""} ${s ? rC.open : ""}`,
        ...(o && {
          role: "button",
          tabIndex: 0,
          "aria-expanded": s,
          onClick: c,
          onKeyDown: (d: KeyboardEvent<HTMLSpanElement>) => {
            if (d.key === "Enter" || d.key === " ") {
              if ((d.preventDefault(), !d.repeat)) a(!s);
            }
          },
        }),
        children:
          t && !s
            ? k(me, {
                children: [
                  m("span", { className: rC.full, children: e }),
                  m("span", { className: rC.short, children: t }),
                ],
              })
            : e,
      }),
      m("span", { className: rC.wave }),
    ],
  });
}
