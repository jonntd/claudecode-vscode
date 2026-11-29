/**
 * components/recovered/GMn.tsx —— admin request 内联操作组件(1:1 还原)。
 *
 * 原始符号(pretty.js 行号,restored/webview/index.pretty.js):
 *   GMn @295398-295499  限流横幅(TPt)内联的 admin request 操作:发送/确认/
 *                      取消/重试;注释锚 295377 有偏,真实锚 295398。
 *                      调用点 TPt @295378:k(me,{children:[…, m(GMn,{...r}), …]}),
 *                      adminAsk 整包展开透传;外层接线 @296994-297009:
 *                      onSend → t.requestAdminLimitIncrease(),
 *                      onConfirmOpened/onConfirmCancelled → 埋点
 *                      "request_more"/"request_more_cancel"。
 *   KMn @295397         发送超时常量 20000(ms):sending 态 20s 后转 failed。
 *   Ub @295324-295329   样式映射(类名后缀 "…_I-P6bg");本文件逐字内联,
 *                      // 与其他 recovered 文件可能重复,集成时去重。
 *   Ae();@295500        React 模块初始化桩,无运行时语义,不转写。
 *
 * 原压缩名 → 转写名对照(GMn 函数体):
 *   offer:e  onSend:t  onConfirmOpened:n  onConfirmCancelled:i
 *   o/r=confirmOpen(确认分支)  s/a=sending  l/c=timedOut(20s 超时置真)
 *   d=confirmSendButtonRef  u=statusRef  h=attemptedRef(点过发送后状态文本抢焦点)
 *   p=failed(lastFileFailed===true || timedOut)  f=statusText  g=statusEl
 *   钩子别名:B=useState @181 / G=useRef @177 / Z=useEffect @154;
 *   元素工厂 m=k=kkt @254959(=React.createElement),me=Yxn @254955
 *   (=Symbol.for("react.fragment") = React.Fragment)。
 *
 * 原版字面语义:
 *   - 状态文本 f 四级取值 @295427-295434:state "sent"|"pending" → doneLabel;
 *     sending 中(本组件态 s 或后端 state "sending")→ "Sending request…";
 *     失败且未进确认 → "Couldn't send your request · ";否则 null。
 *   - 状态 span g @295441-295455:tabIndex -1、role "status";类名 offerPill
 *     (sent|pending)/ askStatus(sending 中)/ 其余无类名(void 0)。
 *   - state "sent"|"pending" 或 sending 中 → 只渲染状态 span @295456-295457。
 *   - 确认分支 @295458-295482:confirmPrompt span + "Send request"按钮
 *     (ref d,打开后自动聚焦)+ " · " + "Cancel"按钮;Send:置 sending 并调
 *     onSend;Cancel:关确认并调 onConfirmCancelled。
 *   - 默认分支 @295483-295498:状态 span + label 按钮;点击先记 attemptedRef,
 *     offer.confirm 为真 → 进确认分支(r(!0)+onConfirmOpened)并 return,
 *     否则直接置 sending + onSend;failed 时按钮文案 "Try again"。
 *   - 三组 useEffect:state/lastFileFailed/revision 任一变化即复位三态
 *     (@295410-295412);sending 挂 KMn 超时,回调参数直传三个 setter
 *     (setTimeout(cb, KMn, a, c, r),cb 体 b(!1),_(!0),x(!1) @295415-295423),
 *     返回 clearTimeout 清理;确认打开聚焦 Send 按钮(@295435-295437)、
 *     状态文本非 null 且尝试过发送时聚焦状态 span(@295438-295440)。
 *   - offer.state 为后端下发字符串,原版未暴露封闭枚举;观察值:GMn 内比较
 *     "sent"/"pending"/"sending"(295428/295430/295456),日志映射侧另见
 *     "can_ask"/"none"(189997-190006)。类型按 string 记,不虚构封闭联合。
 *   - revision 仅用作复位 effect 依赖(295412),原版未暴露类型 → unknown。
 *   - lastFileFailed 严格 === true 判定(295426) → boolean | undefined。
 *   - 原版按钮均无 type 属性,转写保持一致。
 */

import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

/** 样式映射(原 Ub @295324,逐字)// 与其他 recovered 文件可能重复,集成时去重 */
const Ub = {
  usageLink: "usageLink_I-P6bg",
  note: "note_I-P6bg",
  offerPill: "offerPill_I-P6bg",
  askStatus: "askStatus_I-P6bg",
} as const;

/** 发送超时毫秒(原 KMn @295397) */
const KMn = 20000;

/**
 * admin request offer 载荷。原版无独立接口声明,字段按 GMn 读法与调用点
 * (adminRequestOffer 后端下发,Lt @178734 归一化)还原;非枚举字段不虚构联合。
 */
export interface GMnOffer {
  /** 原 e.state:后端下发状态串;观察值 "sent"/"pending"/"sending"(295428/295430/295456) */
  state: string;
  /** 原 e.lastFileFailed:上次发送失败旗标,严格 === true 判定(295426) */
  lastFileFailed?: boolean;
  /** 原 e.revision:仅作复位 effect 依赖(295412),原版未暴露类型 */
  revision?: unknown;
  /** 原 e.doneLabel:sent/pending 时的状态文本(295429) */
  doneLabel?: string;
  /** 原 e.confirmPrompt:确认分支提示文本(295461) */
  confirmPrompt?: string;
  /** 原 e.confirm:点击 label 按钮是否先进确认分支(295489) */
  confirm?: boolean;
  /** 原 e.label:默认按钮文案(295495) */
  label?: string;
}

/** admin request 内联操作 props(原 GMn 解构 @295398-295403) */
export interface GMnProps {
  offer: GMnOffer;
  /** 原 onSend:确认后/免确认直接发送 */
  onSend: () => void;
  /** 原 onConfirmOpened:进入确认分支时回调 */
  onConfirmOpened: () => void;
  /** 原 onConfirmCancelled:取消确认时回调 */
  onConfirmCancelled: () => void;
}

/** admin request 内联操作(原 GMn @295398-295499,逐字还原) */
export function GMn({
  offer,
  onSend,
  onConfirmOpened,
  onConfirmCancelled,
}: GMnProps): ReactElement | null {
  const [confirmOpen, setConfirmOpen] = useState(false); // 原 o/r
  const [sending, setSending] = useState(false); // 原 s/a
  const [timedOut, setTimedOut] = useState(false); // 原 l/c
  const confirmSendButtonRef = useRef<HTMLButtonElement | null>(null); // 原 d
  const statusRef = useRef<HTMLSpanElement | null>(null); // 原 u
  const attemptedRef = useRef(false); // 原 h

  // 原 @295410-295412:state/lastFileFailed/revision 任一变化复位三态
  useEffect(() => {
    setSending(false);
    setTimedOut(false);
    setConfirmOpen(false);
  }, [offer.state, offer.lastFileFailed, offer.revision]);

  // 原 @295413-295425:sending 态挂 KMn 超时;回调参数直传三个 setter,保持原形
  useEffect(() => {
    if (!sending) return;
    const timer = setTimeout(
      (b, _, x) => {
        b(false);
        _(true);
        x(false);
      },
      KMn,
      setSending,
      setTimedOut,
      setConfirmOpen,
    );
    return () => clearTimeout(timer);
  }, [sending]);

  const failed = offer.lastFileFailed === true || timedOut; // 原 p @295426

  // 原 f @295427-295434:状态文本四级取值(注意 sent/pending 且 doneLabel 缺省时
  // 原版 f 为 undefined 而非 null,g 仍渲染、聚焦 effect 仍触发,此处保持原样)
  const statusText =
    offer.state === "sent" || offer.state === "pending"
      ? offer.doneLabel
      : sending || offer.state === "sending"
        ? "Sending request…"
        : failed && !confirmOpen
          ? "Couldn't send your request · "
          : null;

  // 原 @295435-295437:确认打开时聚焦 Send 按钮
  useEffect(() => {
    if (confirmOpen) confirmSendButtonRef.current?.focus();
  }, [confirmOpen]);

  // 原 @295438-295440:状态文本出现且尝试过发送时聚焦状态 span
  useEffect(() => {
    if (statusText !== null && attemptedRef.current) statusRef.current?.focus();
  }, [statusText]);

  // 原 g @295441-295455:状态 span(tabIndex -1 / role status / 三段类名)
  const statusEl =
    statusText === null ? null : (
      <span
        ref={statusRef}
        tabIndex={-1}
        role="status"
        className={
          offer.state === "sent" || offer.state === "pending"
            ? Ub.offerPill
            : sending || offer.state === "sending"
              ? Ub.askStatus
              : void 0
        }
      >
        {statusText}
      </span>
    );

  // 原 @295456-295457:sent|pending 或 sending 态只渲染状态 span
  if (offer.state === "sent" || offer.state === "pending" || sending || offer.state === "sending")
    return statusEl;

  // 原 @295458-295482:确认分支
  if (confirmOpen)
    return (
      <>
        <span>{offer.confirmPrompt}</span>
        {" "}
        <button
          ref={confirmSendButtonRef}
          className={Ub.usageLink}
          onClick={() => {
            attemptedRef.current = true;
            setSending(true);
            onSend();
          }}
        >
          Send request
        </button>
        {" "}
        {"·"}
        {" "}
        <button
          className={Ub.usageLink}
          onClick={() => {
            setConfirmOpen(false);
            onConfirmCancelled();
          }}
        >
          Cancel
        </button>
      </>
    );

  // 原 @295483-295498:默认分支(状态 span + 发送/重试按钮)
  return (
    <>
      {statusEl}
      <button
        className={Ub.usageLink}
        onClick={() => {
          attemptedRef.current = true;
          if (offer.confirm) {
            setConfirmOpen(true);
            onConfirmOpened();
            return;
          }
          setSending(true);
          onSend();
        }}
      >
        {failed ? "Try again" : offer.label}
      </button>
    </>
  );
}
