/**
 * StatusDialog —— /status 对话框（原版 webview 逆向还原）。
 *
 * 原始符号：fFt @ index.pretty.js 行 303204-303279（57 行，JSX 1:1 全量翻译）。
 * 功能：调用 load() 拉取分节状态（title + rows[label,value]），loading /
 *       failed / ready 三态渲染；label 经 eFn 做已知键名改写
 *       （cwd → "Working folder"、"Peer address" → "Messaging address"、
 *       "Session kind" → "Session type"）。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect
 *            （本组件未用到 ut/At/Dt/ni）
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   n/i       加载状态 {kind:"loading"} | {kind:"failed",message} |
 *             {kind:"ready",sections}（useState {kind:"loading"}）
 *   o         load 的 ref 镜像（渲染期同步 o.current = e）
 *
 * 依赖：tr（通用对话框外壳，index.pretty.js 行 272172）→ placeholders.Dialog；
 *       样式模块 oC（DyZjWw 哈希，7 类）@303187 —— styles.ts 未收录，
 *       本文件本地内联，原键名 + 哈希值 1:1。
 */

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Dialog } from "./placeholders"; // tr @272172 —— 通用对话框外壳（占位）

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** 单行状态（label 可缺省，eFn 会兜底为 ""） */
export interface StatusRow {
  label?: string;
  /** 源码直接透传给 children（unknown；渲染时可为任意 ReactNode） */
  value: unknown;
  [k: string]: unknown;
}

export interface StatusSection {
  title: string;
  rows: StatusRow[];
  [k: string]: unknown;
}

export interface StatusDialogProps {
  /**
   * 返回分节状态列表；失败由 Promise reject 携带原因。
   * 类型放宽 for ChatArea wiring：session.getStatus 返回 Promise<unknown>，
   * 此处放宽为 unknown，组件入口再窄化（仅类型层，运行时逻辑不变）。
   */
  load: unknown;
  onClose: () => void;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

type StatusState =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; sections: StatusSection[] };

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联：var oC @303187（DyZjWw，7 类，styles.ts 未收录）
 * ════════════════════════════════════════════════════════════════════ */
const oC = {
  message: "message_DyZjWw",
  section: "section_DyZjWw",
  sectionTitle: "sectionTitle_DyZjWw",
  rows: "rows_DyZjWw",
  row: "row_DyZjWw",
  label: "label_DyZjWw",
  value: "value_DyZjWw",
};

/* ════════════════════════════════════════════════════════════════════
 * 模块级辅助（原符号与行号，逻辑 1:1）
 * ════════════════════════════════════════════════════════════════════ */

// JOn @303197 —— label 改写映射
const JOn: Record<string, string> = {
  cwd: "Working folder",
  "Peer address": "Messaging address",
  "Session kind": "Session type",
};

// eFn @303201 —— label 展示改写（未知值原样返回，缺省为 ""）
function eFn(e: string | undefined): string {
  return e === void 0 ? "" : (JOn[e] ?? e);
}

/* ════════════════════════════════════════════════════════════════════
 * fFt → StatusDialog
 * ════════════════════════════════════════════════════════════════════ */
export function StatusDialog({
  load: eUnknown,
  onClose: t,
}: StatusDialogProps) {
  // 类型放宽 for ChatArea wiring：load 窄化回精确形状（仅类型断言，运行时逻辑不变）
  const e = eUnknown as () => Promise<StatusSection[]>;
  const [n, i] = useState<StatusState>({ kind: "loading" }); // 加载状态
  const o = useRef<() => Promise<StatusSection[]>>(e); // load 的 ref 镜像
  o.current = e;

  // 挂载时拉取一次（卸载后丢弃结果）
  useEffect(() => {
    let r = false;
    return (
      o
        .current()
        .then((s) => {
          if (!r) i({ kind: "ready", sections: s });
        })
        .catch((s: unknown) => {
          if (!r)
            i({
              kind: "failed",
              message: s instanceof Error ? s.message : String(s),
            });
        }),
      () => {
        r = true;
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Dialog title="Status" onClose={t} maxWidth={560} scrollInside={true}>
      {n.kind === "loading" && (
        <p className={oC.message}>Loading status…</p>
      )}
      {n.kind === "failed" && (
        // 源码 children 为数组 ["Could not load status: ", n.message]
        <p className={oC.message}>
          {"Could not load status: "}
          {n.message}
        </p>
      )}
      {n.kind === "ready" &&
        n.sections.map((r) => (
          // key 为分节标题本身（源码以 r.title 作 key）
          <section className={oC.section} key={r.title}>
            <h3 className={oC.sectionTitle}>{r.title}</h3>
            <dl className={oC.rows}>
              {r.rows.map((s, a) => (
                // 行以索引为 key
                <div className={oC.row} key={a}>
                  <dt className={oC.label}>{eFn(s.label)}</dt>
                  <dd className={oC.value}>{s.value as ReactNode}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
    </Dialog>
  );
}
