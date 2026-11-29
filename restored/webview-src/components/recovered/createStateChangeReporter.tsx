/**
 * createStateChangeReporter —— 状态变化播报工厂(true→warn 文 / false→ok 文,原版 webview 逆向还原)。
 *
 * 原始符号:fIt @271055-271061(restored/webview/index.pretty.js):
 *   function fIt(e) {
 *     let t = !1;
 *     return function (i, o, r) {
 *       if (i === t) return;
 *       ((t = i), e(i ? o : r));
 *     };
 *   }
 * 已逐字比对出厂压缩真身(webview/index.js):
 *   function fIt(e){let t=!1;return function(i,o,r){if(i===t)return;t=i,e(i?o:r)}}
 *
 * 语义:闭包记上一次状态 t(原压缩名 t,初值 !1);新状态 i 与 t 严格相等(===)则静默返回;
 * 否则先写 t=i 再调播报出口 e(i ? o : r) —— true 播 o(warn 文),false 播 r(ok 文)。
 * 注意:初值是 !1(false),故首次以 false 调用是静默 no-op。还原产物 build@241893
 * (webview/index.js:241893 `var createStateChangeReporter`)写的是 `let previous;`(undefined),
 * 其首调 false 会播 ok 文 —— 与原版失真;本文件按原版 !1 对齐,集成时以本文件为准。
 *
 * 出口 sink 即播报函数 _g(announce,@255522-255527);调用点:dA @271243-271248
 * (useEffect 桥)→ dA(c, d, XIt)@272313、dA(n, fW, Wse)@274344、dA(Q, fW, Wse)@309169。
 * 原压缩参数名:e→sink,i→state,o→warnMessage,r→okMessage。
 */
export function createStateChangeReporter(
  sink: (message: string) => void,
): (state: boolean, warnMessage: string, okMessage: string) => void {
  let previous = false;
  return (state, warnMessage, okMessage) => {
    if (state === previous) return;
    previous = state;
    sink(state ? warnMessage : okMessage);
  };
}
