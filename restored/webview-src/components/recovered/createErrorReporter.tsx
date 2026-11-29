/**
 * createErrorReporter —— 错误播报工厂（原 uW @271062-271074，restored/webview/index.pretty.js）。
 *
 * 语义（逐行对齐原版压缩体）：
 *   - 返回 (message, suppress=false) 闭包；内部持有 primed（原 t，是否已建基线）
 *     与 last（原 n，上一次消息，初值 undefined）。
 *   - 每次调用先算 changed（原 s，message !== last）再无条件刷新 last —— 即使
 *     本次被静默，基线也已前移。
 *   - 首次调用只建基线（原 !t 分支：t=!0 后直接 return），不播报。
 *   - suppress 为真 / 消息未变化（原 !s）/ 消息为 falsy（原 !o，undefined、""、0、false 等）
 *     → 静默 return。
 *   - 否则播报逐字模板 `Error: ${message}`（前缀 "Error: "，大写 E + 冒号 + 空格）。
 *
 * 调用点（原版）：
 *   - @271190  let x = uW(e)            —— observeError 工厂（错误文本 + isLoading 双参观察者）
 *   - @274340  let [i] = B(() => uW(_g)) —— 播报出口接 announce（_g @255522）
 *   - @308905  let de = uW(_g)          —— teleportError 订阅出口
 *   - @274311  t.observeError(e.error.value, e.isLoading.value)
 *              —— 第二实参在原版调用点传 isLoading：加载中真值 → 静默不播报。
 *
 * 备注：message 按原版调用点实参类型标 unknown（store.ts:359/1606 的 error 信号即
 * sig<unknown>）；模板插值将其转成 string 后交给 report，sink 签名保持 (text: string)。
 */
export function createErrorReporter(
  /** 原 e —— 播报出口（原版接 announce/_g） */
  report: (text: string) => void,
): (message: unknown, suppress?: boolean) => void {
  /** 原 t —— 是否已建基线 */
  let primed = false;
  /** 原 n —— 上一次消息（初值 undefined） */
  let last: unknown;
  return (message, suppress = false) => {
    /** 原 s —— 消息相对上次是否变化（判定前先无条件刷新 n） */
    const changed = message !== last;
    last = message;
    if (!primed) {
      primed = true;
      return;
    }
    if (suppress || !changed || !message) return;
    report(`Error: ${message}`);
  };
}
