/**
 * ExportDialog —— 导出对话对话框（原版 webview 逆向还原）。
 *
 * 原始符号：FDt @ index.pretty.js 行 285068-285098（JSX 1:1 全量翻译）。
 * 功能：load() 预生成纯文本导出 → 提供三个按钮
 *       ① "Copy to clipboard"（primary，写剪贴板，成功/失败均上报 onExported）
 *       ② "Save to file"（仅 load 返回 saveAvailable 时出现，onSave 打开编辑器保存，
 *          成功后提示并 onClose；失败回到 idle 并提示错误）
 *       ③ "Close"。
 *       中部展示状态行（loading/failed/字符数统计）+ 默认文件名 + 操作结果 role=status。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect  At=useMemo
 *            m/k=createElement（此处已还原为字面 JSX）
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   o/r       加载状态 {kind:"loading"} | {kind:"failed",message} |
 *             {kind:"ready",text,defaultFilename,saveAvailable}（useState {kind:"loading"}）
 *   s/a       操作结果文案（useState ""）
 *   l         load 的 ref 镜像（渲染期同步 l.current = e）
 *   c         {status, onSave, onExported, onClose} 的 ref 镜像（渲染期同步），
 *             让按钮回调永远读到最新闭包
 *   d         保存状态 ref："idle" | "saving" | "saved"（防 Save to file 重入）
 *   u         是否有 "Save to file" 按钮（ready 且 saveAvailable）
 *   h         useMemo 的 tr buttons 数组（依赖 [u]）
 *
 * 依赖：tr（通用对话框外壳，index.pretty.js 行 272172）→ placeholders.Dialog；
 *       样式模块 KW（adbcGQ 哈希，4 类）@285062 —— 已收录于 styles.ts 的
 *       stylesadbcGQ，本文件以 KW 别名导入，键名 + 哈希值 1:1。
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "./placeholders"; // tr @272172 —— 通用对话框外壳（占位）
import { stylesadbcGQ as KW } from "../styles"; // @285062 —— export 对话框样式模块

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** load() 返回（ready 时在源码中被展开进状态对象） */
export interface ExportDialogLoadResult {
  /** 完整对话的纯文本 */
  text: string;
  /** "Save to file" 会提供的默认文件名 */
  defaultFilename: string;
  /** 宿主是否支持保存为文件 */
  saveAvailable: boolean;
  [k: string]: unknown;
}

/** onExported 的第一参数（复制到剪贴板 / 保存为文件） */
export type ExportDialogChannel = "clipboard" | "file";

/** tr 的 buttons 数组项（Dialog 占位为 any，这里独立成类型便于阅读） */
export interface ExportDialogButton {
  label: string;
  primary?: boolean;
  onClick: () => void;
}

export interface ExportDialogProps {
  /** 预生成导出文本；失败由 Promise reject 携带原因 */
  load: () => Promise<ExportDialogLoadResult>;
  /** 请求宿主保存文件（编辑器另存为流程）；成功 resolve / 失败 reject */
  onSave: () => Promise<void>;
  /** 导出动作完成上报（channel, succeeded）；即使失败也会调用 */
  onExported: (channel: ExportDialogChannel, succeeded: boolean) => void;
  onClose: () => void;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/** o/r 的状态精确联合类型 */
type ExportStatus =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | ({ kind: "ready" } & ExportDialogLoadResult);

/* ════════════════════════════════════════════════════════════════════
 * FDt → ExportDialog
 * ════════════════════════════════════════════════════════════════════ */
export function ExportDialog({
  load: e,
  onSave: t,
  onExported: n,
  onClose: i,
}: ExportDialogProps) {
  const [o, r] = useState<ExportStatus>({ kind: "loading" }); // 加载状态
  const [s, a] = useState(""); // 操作结果文案
  const l = useRef<() => Promise<ExportDialogLoadResult>>(e); // load 的 ref 镜像
  l.current = e;

  // 挂载时预生成一次（卸载后丢弃结果）
  useEffect(() => {
    let p = false;
    return (
      l
        .current()
        .then((f) => {
          if (!p) r({ kind: "ready", ...f });
        })
        .catch((f: unknown) => {
          if (!p)
            r({
              kind: "failed",
              message: f instanceof Error ? f.message : String(f),
            });
        }),
      () => {
        p = true;
      }
    );
  }, []);

  // 回调镜像 ref：按钮闭包里始终取最新 status / onSave / onExported / onClose
  const c = useRef<{
    status: ExportStatus;
    onSave: () => Promise<void>;
    onExported: (channel: ExportDialogChannel, succeeded: boolean) => void;
    onClose: () => void;
  }>({ status: o, onSave: t, onExported: n, onClose: i });
  c.current = { status: o, onSave: t, onExported: n, onClose: i };

  const d = useRef<"idle" | "saving" | "saved">("idle"); // Save to file 重入守卫
  const u = o.kind !== "ready" || o.saveAvailable; // 是否出现 "Save to file"
  const h = useMemo<ExportDialogButton[]>(
    () => [
      {
        label: "Copy to clipboard",
        primary: true,
        onClick: () => {
          const p = c.current.status;
          if (p.kind !== "ready") return;
          Promise.resolve()
            .then(() => navigator.clipboard.writeText(p.text))
            .then(
              () => {
                a("Copied to clipboard");
                c.current.onExported("clipboard", true);
              },
              () => {
                a("Could not copy to clipboard");
                c.current.onExported("clipboard", false);
              },
            );
        },
      },
      ...(u
        ? [
            {
              label: "Save to file",
              onClick: () => {
                // 保存中 / 非就绪时直接忽略点击
                if (c.current.status.kind !== "ready" || d.current !== "idle")
                  return;
                d.current = "saving";
                c.current
                  .onSave()
                  .then(
                    () => {
                      d.current = "saved";
                      a("Opened in the editor; choose where to save it");
                      c.current.onExported("file", true);
                      c.current.onClose();
                    },
                    (p: unknown) => {
                      d.current = "idle";
                      a(
                        `Could not save the file: ${
                          p instanceof Error ? p.message : String(p)
                        }`,
                      );
                      c.current.onExported("file", false);
                    },
                  );
              },
            },
          ]
        : []),
      { label: "Close", onClick: () => c.current.onClose() },
    ],
    [u],
  );

  return (
    <Dialog
      title="Export conversation"
      onClose={i}
      buttons={h}
      maxWidth={440}
    >
      <p className={KW.message}>
        {o.kind === "loading"
          ? "Preparing the conversation…"
          : o.kind === "failed"
            ? `Could not prepare the conversation: ${o.message}`
            : `The whole conversation as plain text, ${o.text.length.toLocaleString()} characters.`}
      </p>
      {o.kind === "ready" && o.saveAvailable && (
        <p className={KW.filename}>
          {"Save to file offers the name "}
          <span className={KW.filenameValue}>{o.defaultFilename}</span>
        </p>
      )}
      {/* 源码 role="status" 的操作结果行 */}
      <p className={KW.status} role="status">
        {s}
      </p>
    </Dialog>
  );
}
