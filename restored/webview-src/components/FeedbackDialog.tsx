/**
 * FeedbackDialog —— 反馈对话框（原版 webview 逆向还原）。
 *
 * 原始符号：IA @ index.pretty.js 行 282198-282288（90 行，JSX 1:1 全量翻译）。
 * 功能：多行 textarea 反馈框（Esc 关闭 / Cmd+Ctrl+Enter 提交）、
 *       savedLocally 分支提示（本地保存，不上传）vs 上传说明 +
 *       “Learn more”链接（Pae = data-usage 文档），Skip / Send feedback
 *       (Save report) 两个按钮；经 Jb（react-dom createPortal，行 7511）
 *       渲染到 document.body。
 *
 * CSS 模块：Z5（p9b3Kg 哈希，6 类）@ index.pretty.js 行 282194，
 *           styles.ts 未收录，本文件本地内联，原键名 + 哈希值 1:1。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect
 *            m/k=createElement（已还原为字面 JSX）
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   l/c       反馈文本（useState(initialText)，isOpen 时重置为 initialText）
 *   d         textarea ref（打开后 setTimeout(0) 聚焦）
 */

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "./placeholders"; // tr @272172 —— 通用对话框外壳（占位）

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

export interface FeedbackDialogProps {
  isOpen: boolean;
  initialText?: string;
  /** 提交裁剪后的文本（源码同步调用，随后立即 onClose） */
  onSubmit: (text: string) => unknown;
  onClose: () => void;
  openURL: (url: string) => void;
  /**
   * true：反馈保存为本地文件（不上传）。
   * 类型放宽 for ChatArea wiring：session.feedbackSavedLocally 为 unknown，
   * 此处放宽为 unknown（组件内仅用于真值判断，无需额外窄化）。
   */
  savedLocally?: unknown;
  title?: string;
  placeholder?: string;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联：var Z5 @282194（p9b3Kg，6 类，styles.ts 未收录）
 * ════════════════════════════════════════════════════════════════════ */
const Z5 = {
  textarea: "textarea_p9b3Kg",
  hint: "hint_p9b3Kg",
  hintLink: "hintLink_p9b3Kg",
  actions: "actions_p9b3Kg",
  secondaryButton: "secondaryButton_p9b3Kg",
  primaryButton: "primaryButton_p9b3Kg",
};

/* ════════════════════════════════════════════════════════════════════
 * 模块级常量
 * ════════════════════════════════════════════════════════════════════ */

// Pae @282197 —— 数据使用说明文档
const Pae = "https://code.claude.com/docs/en/data-usage";

/* ════════════════════════════════════════════════════════════════════
 * IA → FeedbackDialog
 * ════════════════════════════════════════════════════════════════════ */
export function FeedbackDialog({
  isOpen: e,
  initialText: t = "",
  onSubmit: n,
  onClose: i,
  openURL: o,
  savedLocally: r = false,
  title: s = "What went wrong?",
  placeholder: a = "Tell us more (optional)",
}: FeedbackDialogProps) {
  const [l, c] = useState(t); // 反馈文本
  const d = useRef<HTMLTextAreaElement | null>(null); // textarea ref

  // 打开时重置文本并异步聚焦（源码未清理该 setTimeout）
  useEffect(() => {
    if (e) {
      c(t);
      setTimeout(() => d.current?.focus(), 0);
    }
  }, [e, t]);

  if (!e) return null;

  // u —— 提交裁剪后的文本并关闭
  function u() {
    n(l.trim());
    i();
  }

  // h —— Esc 关闭；Cmd/Ctrl+Enter 提交；IME 组合期间忽略
  function h(p: ReactKeyboardEvent<HTMLTextAreaElement>) {
    p.stopPropagation();
    if (p.nativeEvent.isComposing) return;
    if (p.key === "Escape") {
      p.preventDefault();
      i();
    } else if (p.key === "Enter" && (p.metaKey || p.ctrlKey)) {
      p.preventDefault();
      u();
    }
  }

  // Jb = ReactDOM.createPortal（react-dom 内部符号 @7511），渲染到 document.body
  return createPortal(
    <Dialog title={s} onClose={i}>
      <textarea
        ref={d}
        className={Z5.textarea}
        value={l}
        onChange={(p) => c(p.target.value)}
        onKeyDown={h}
        placeholder={a}
        rows={4}
      />
      {r ? (
        // 本地保存分支：明确说明不上传、脱敏、去向
        <p className={Z5.hint}>
          Nothing is sent. Your feedback, environment info, and the current
          session transcript are saved on this computer as one file, with known
          API keys and tokens removed. Send that file to your Anthropic account
          representative or attach it to your support request.
        </p>
      ) : (
        // 上传分支：说明会随报告采集，附 Learn more 链接
        <p className={Z5.hint}>
          This report includes your feedback, environment info, and the current
          session transcript. We may use these to debug related issues and
          improve Claude Code.{" "}
          <button
            type="button"
            className={Z5.hintLink}
            onClick={() => o(Pae)}
          >
            Learn more
          </button>
        </p>
      )}
      <div className={Z5.actions}>
        <button type="button" className={Z5.secondaryButton} onClick={i}>
          Skip
        </button>
        <button type="button" className={Z5.primaryButton} onClick={u}>
          {r ? "Save report" : "Send feedback"}
        </button>
      </div>
    </Dialog>,
    document.body,
  );
}
