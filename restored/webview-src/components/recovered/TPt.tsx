/**
 * components/recovered/TPt.tsx —— 用量/限流横幅(1:1 还原)。
 *
 * 原始符号(pretty.js 行号,restored/webview/index.pretty.js):
 *   TPt @295330-295396  限流横幅:第一行原文 + 第二行 markdown 注释(note)+
 *                      可选 "Get more usage"/offer pill/admin request(GMn)/
 *                      "View usage"/可选 learn more 链接。
 *                      注释锚有偏:placeholders.tsx:4114 写 @295320,该行落在
 *                      composer 输入样式对象尾部("modelIndicator_cKsPxg" 之后
 *                      的 "};"/Ae(); 前),真实锚为 295330(本文件已核对)。
 *   Ub @295324-295329   样式映射(类名后缀 "…_I-P6bg");本文件逐字内联,
 *                      // 与 recovered/GMn.tsx 可能重复,集成时去重。
 *   Q9 @186108-186109   换行分隔符,模板字面量 "\n"(与 oWe 同一 var 声明)。
 *   Ae(); @295323       React 模块初始化桩,无运行时语义,不转写。
 *
 * 依赖(既有实现,直接 import,集成时如有重复以彼处为准):
 *   gy @290936-290956   → ./gy   横幅条基组件(color/onClose/closeTooltip/children;
 *                         关闭按钮 aria-label+title=closeTooltip,data-color=color)
 *   GMn @295398-295499  → ./GMn  admin request 内联操作(adminAsk 整包展开透传)
 *   Ic @266353          → ../MarkdownRenderer 的 MarkdownIc(Ic 的既有 1:1 转写,
 *                         content/streaming/links 均逐字;此处只传 content)
 *
 * hooks/元素工厂(全树约定,与 fPt.tsx/GMn.tsx 头注一致):
 *   m/k=同一 jsx 工厂 kkt(@254980-254981,react-jsx automatic runtime,JSX 等价),
 *   me=Fragment(@254979)。原版符号间的 Ae() 调用是 bundler 模块初始化副作用,
 *   非渲染行为,转写省略。
 *
 * 原版字面语义(@295341-295395):
 *   - message 按换行(Q9="\n")拆成两段:c=第一行(纯文本),d=第二行(走
 *     markdown 渲染器 Ic,包在 span.note 里,后随 " ·"+空格)。d 为
 *     undefined(无换行)或 ""(空行)时该段整体不渲染(原 `d &&` 短路,
 *     "" 时子元素位求值为 "",React 渲染为无)。
 *   - 外层 gy:color 直传(data-color);closeTooltip=color==="warning"?
 *     "Dismiss warning":"Dismiss";onClose 直传(回调收点击事件对象)。
 *   - 内容 span 样式 { minWidth: 0, overflowWrap: "anywhere" }(逐字)。
 *   - "View usage" 按钮无条件渲染(onViewUsage 未传时 onClick 为 undefined,
 *     按钮仍在——原版无守卫,保持一致)。
 *   - onGetMoreUsage 在场 → 渲染 "Get more usage" 按钮;offerPill 在场时其前
 *     再渲染 span.offerPill;各段以 " ·" + 空格 / 空格+"·"+空格 逐字分隔。
 *   - 仅当 onGetMoreUsage 不在(!i)且 adminAsk 在场时渲染 <GMn {...adminAsk} />。
 *   - onLearnMore 在场 → 追加 空格+"·"+空格+按钮,文案=learnMoreLabel
 *     (缺省 "Learn more")。
 *   - 调用点 @296994-297023:color 为 "normal"|"warning";onGetMoreUsage/
 *     adminAsk/onLearnMore 可为 undefined;offerPill=YVe(rd,_m)=creditOffer
 *     .label(string|undefined @189977-189980);message=yp??
 *     rateLimitWarning.value(sig<string|null>,store.ts:1381)。
 *   - 原版按钮均无 type 属性,转写保持一致。
 */

import type { ReactElement } from "react";

import { gy } from "./gy";
import { GMn, type GMnProps } from "./GMn";
import { MarkdownIc } from "../MarkdownRenderer";

/** 样式映射(原 Ub @295324,逐字)// 与 recovered/GMn.tsx 可能重复,集成时去重 */
const Ub = {
  usageLink: "usageLink_I-P6bg",
  note: "note_I-P6bg",
  offerPill: "offerPill_I-P6bg",
  askStatus: "askStatus_I-P6bg",
} as const;

/** 换行分隔符(原 Q9 @186108,模板字面量 "\n") */
const Q9 = "\n";

/** JSX 用大写别名(小写开头标识符在 JSX 中会被当作内建元素;与 gy.tsx 的 Eu 同法) */
const Gy = gy;

/** 用量/限流横幅 props(原 TPt 解构 @295330-295340) */
export interface TPtProps {
  /** 原 message=e:限流文案;按换行拆分,第二行走 markdown 渲染(必传,调用点以 wp 真值守卫) */
  message: string;
  /** 原 color=t:data-color 值;调用点取 "normal"/"warning",缺省 "warning" */
  color?: string;
  /** 原 onViewUsage=n:"View usage" 按钮 onClick(按钮无条件渲染) */
  onViewUsage?: () => void;
  /** 原 onGetMoreUsage=i:在场时渲染 "Get more usage" 按钮并压制 adminAsk 段 */
  onGetMoreUsage?: () => void;
  /** 原 offerPill=o:creditOffer.label(@189977-189980,string|undefined) */
  offerPill?: string;
  /** 原 adminAsk=r:GMnProps 整包展开透传给 GMn;仅当 onGetMoreUsage 不在场时渲染 */
  adminAsk?: GMnProps;
  /** 原 onLearnMore=s:在场时追加 learn-more 按钮 */
  onLearnMore?: () => void;
  /** 原 learnMoreLabel=a:learn-more 按钮文案,缺省 "Learn more" */
  learnMoreLabel?: string;
  /** 原 onClose=l:直传 gy 的关闭按钮 onClick(回调收点击事件对象) */
  onClose?: () => void;
}

/** 用量/限流横幅(原 TPt @295330-295396,逐字还原) */
export function TPt({
  message, // 原 e
  color = "warning", // 原 t
  onViewUsage, // 原 n
  onGetMoreUsage, // 原 i
  offerPill, // 原 o
  adminAsk, // 原 r
  onLearnMore, // 原 s
  learnMoreLabel = "Learn more", // 原 a
  onClose, // 原 l
}: TPtProps): ReactElement {
  // 原 @295341:d 在 message 无换行时运行期为 undefined(split 的 TS 类型不体现)
  const [c, d] = message.split(Q9);
  return (
    <Gy
      color={color}
      onClose={onClose}
      closeTooltip={color === "warning" ? "Dismiss warning" : "Dismiss"}
    >
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
        {c}
        {" ·"}
        {" "}
        {d && (
          <span className={Ub.note}>
            <MarkdownIc content={d} />
            {" ·"}
            {" "}
          </span>
        )}
        {onGetMoreUsage && (
          <>
            {offerPill && (
              <>
                <span className={Ub.offerPill}>{offerPill}</span>
                {" ·"}
                {" "}
              </>
            )}
            <button className={Ub.usageLink} onClick={onGetMoreUsage}>
              Get more usage
            </button>
            {" "}
            {"·"}
            {" "}
          </>
        )}
        {!onGetMoreUsage && adminAsk && (
          <>
            <GMn {...adminAsk} />
            {" ·"}
            {" "}
          </>
        )}
        <button className={Ub.usageLink} onClick={onViewUsage}>
          View usage
        </button>
        {onLearnMore && (
          <>
            {" "}
            {"·"}
            {" "}
            <button className={Ub.usageLink} onClick={onLearnMore}>
              {learnMoreLabel}
            </button>
          </>
        )}
      </span>
    </Gy>
  );
}
