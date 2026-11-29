/**
 * logHeaderStateWarning —— 头部状态变化屏幕阅读器播报桥(原 dA @271243-271248,
 * restored/webview/index.pretty.js;已对照出厂压缩真身 webview/index.js 逐字核实:
 *   function dA(e,t,n){let[i]=B(()=>fIt(_g));Z(()=>{i(e,t,n)},[i,e,t,n])}
 * )。
 *
 * 符号对应:e→state,t→warnMessage,n→okMessage,i→report;
 * B→useState(pretty.js:181-183)、Z→useEffect(pretty.js:157-160)。
 * 语义:组件体内用 useState 惰性初始化器(原 B(()=>fIt(_g)))建一个
 * createStateChangeReporter(sink=pushErrorLog),工厂每组件实例只跑一次;
 * useEffect(原 Z)在挂载及 [report,state,warnMessage,okMessage] 任一依赖变化时
 * 重跑 report(e,t,n) —— 同态重调由 reporter 内部(原 fIt 的 t=!1 基线)静默去重。
 * 本函数为 React 自定义 hook(体内调 useState/useEffect),必须在组件顶层
 * 无条件调用。原版调用点:dA(c,d,XIt)@272313、dA(n,fW,Wse)@274344、
 * dA(Q,fW,Wse)@309169(AppShell.tsx:567 即第三处的还原调用)。
 *
 * 依赖来源说明:
 *   - fIt(createStateChangeReporter):recovered/createStateChangeReporter.tsx 已存在,直接 import。
 *   - _g(pushErrorLog):recovered/pushErrorLog.tsx 不存在,但该依赖的完整真身子系统
 *     (压缩体 `function _g(e){let t=e.trim();...}`,连同 cH/b7e/v7e=400/v5/Dwn=5/Ab/koe)
 *     已逐字还原于本项目 webview-src/announce.ts(导出名 announce),且
 *     placeholders.tsx:5699 已 `export { announce as pushErrorLog }`。原版全应用只有
 *     一条共享播报队列(AppShell.tsx:38 挂 ../announce 的 AnnouncementLiveRegion),
 *     故本文件不转写第二份队列 —— 那会发明原版没有的双队列行为,而是直接 import
 *     既有实现。// 与 recovered/pushErrorLog.tsx 可能重复,集成时去重:若日后出现
 *     recovered/pushErrorLog.tsx,应改 import 且仍须指向 announce.ts 同一队列,
 *     不得产生第二条独立队列。
 */
import { useEffect, useState } from "react";
import { createStateChangeReporter } from "./createStateChangeReporter";
import { announce as pushErrorLog } from "../../announce";

/** 原 dA —— 头部状态变化播报 hook(调用形制同原 dA(e,t,n),返回 void) */
export function logHeaderStateWarning(
  /** 原 e —— 当前状态(布尔;原调用点取信号 .value,如 hostUnresponsive.value) */
  state: boolean,
  /** 原 t —— true 播的告警文(原调用点接 fW @272081) */
  warnMessage: string,
  /** 原 n —— false 播的恢复文(原调用点接 Wse @272086 / XIt @272087) */
  okMessage: string,
): void {
  let [report] = useState(() => createStateChangeReporter(pushErrorLog));
  useEffect(() => {
    report(state, warnMessage, okMessage);
  }, [report, state, warnMessage, okMessage]);
}
