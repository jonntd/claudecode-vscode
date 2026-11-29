/**
 * components/recovered/McpServerFilterInput.tsx —— MCP/命令面板过滤输入框（1:1 还原）。
 *
 * 原始符号（restored/webview/index.pretty.js 行号）：
 *   X7  @284285-284288  CSS 模块 { searchContainer: "searchContainer_-FIyPw",
 *                        searchInput: "searchInput_-FIyPw" } → styles.ts stylesFIyPw
 *   $ae @284289-284310  function $ae({ value: e, onChange: t, placeholder: n,
 *                        autoFocus: i = !1 }) —— 服务器过滤输入框
 *
 * hooks 语义（bundle 内部别名）：G=useRef（pretty.js:178）  Z=useEffect（pretty.js:160）
 *   m=jsx runtime createElement —— 本文件按 react-jsx 直接写 JSX。
 *
 * 行为（原版字面语义）：
 *   - 外层 div.searchContainer 包一个 input[type=text].searchInput；
 *     placeholder 同时写进 aria-label（原 "aria-label": n）。
 *   - autoFocus=true 时挂载后经 0ms setTimeout 聚焦；原版把 ref 作为 setTimeout
 *     第三实参传给回调（原 setTimeout((s) => s.current?.focus(), 0, o)，非闭包捕获），
 *     卸载/autoFocus 变化时 clearTimeout 清理。
 *   - onChange 透传 input 新值（原 (r) => t(r.target.value)）；value 直传无 ?? 收敛。
 *
 * 交叉验证（还原工程重建产物 restored/webview/index.js build@243203）：
 *   该处同名组件是简化重建（无容器 div/aria-label、value ?? ""、定时器闭包化），
 *   与 shipped 原版不一致；本文件以 shipped 原版（webview/index.js 压缩体，与
 *   pretty.js $ae 逐字一致）为准。
 *
 * 调用点：@284658（McpDialog，placeholder="Filter servers…"，autoFocus:!0）、
 *   @303052（Slash commands 面板，placeholder="Filter commands…"，autoFocus:!0）。
 */

import { useEffect, useRef, type RefObject } from "react";
import type { ReactNode } from "react";
import { stylesFIyPw as X7 } from "../../styles";

export interface McpServerFilterInputProps {
  /** 受控值（原 e；两处调用点均为 useState("") 字符串） */
  value: string;
  /** 输入回调，透传新值（原 t） */
  onChange: (value: string) => void;
  /** 占位文案，同时用作 aria-label（原 n） */
  placeholder?: string;
  /** 挂载后延迟聚焦（原 i，缺省 false） */
  autoFocus?: boolean;
}

/** $ae @284289-284310 —— 服务器/命令过滤输入框 */
export function McpServerFilterInput({
  value, // 原 e
  onChange, // 原 t
  placeholder, // 原 n
  autoFocus = false, // 原 i = !1
}: McpServerFilterInputProps): ReactNode {
  const inputRef = useRef<HTMLInputElement | null>(null); // 原 let o = G(null)
  useEffect(() => {
    // 原 Z(() => { if (!i) return; let r = setTimeout((s) => s.current?.focus(), 0, o); return () => clearTimeout(r); }, [i])
    if (!autoFocus) return;
    const timer = setTimeout((ref: RefObject<HTMLInputElement | null>) => ref.current?.focus(), 0, inputRef);
    return () => clearTimeout(timer);
  }, [autoFocus]);
  return (
    <div className={X7.searchContainer}>
      <input
        ref={inputRef}
        type="text"
        className={X7.searchInput}
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(r) => onChange(r.target.value)}
      />
    </div>
  );
}
