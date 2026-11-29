/**
 * MemoryDialog —— Memory / Instructions 对话框（原版 webview 逆向还原）。
 *
 * 原始符号：jDt @ index.pretty.js 行 285326-285608（283 行，JSX 1:1 全量翻译）。
 * 子组件/辅助（均随文件完整还原）：
 *   pAn  @285609  记忆详情编辑器（读/编辑/保存/删除/在编辑器打开 + Esc 分层）
 *   $W   @282918  两段式删除确认控件（Remove/Confirm delete/Deleting…）
 *   $Dt  @285262  listing → 行列表（instructions=文件；memory=开关+记忆+文件夹）
 *   uAn  @285216  文件行描述改写；aTe @285246 相对时间；bp @285225 文本净化
 *   Hb   @285233  错误 → 单行净化文案；HDt/GW/WDt/UDt/VDt @285093-285215
 *   gp   @282985  unconfirmed 原因文案（"the change"）
 *   Sh   @274554  开关组件（占位 pc）
 * 功能：kind="memory" 显示 Auto-memory / Auto-dream 开关（可写时直接切换，
 *       onSetSetting 乐观更新 + pending/unconfirmed 双文案）、记忆列表
 *       （点击进入 pAn 编辑器）、文件夹/文件项；kind="instructions" 仅列
 *       files。↑↓/Enter/Esc 键盘导航（body role=listbox）。
 *
 * CSS 模块：
 *   _i（XfsNxw 哈希，17 类）@285304 —— 本地内联（全量）；
 *   Ee（IHCQeQ @278580）子集：formActions/actionButton/primaryButton/
 *   dangerButton/confirmRemoveRow/confirmRemoveText。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect  ut=useCallback
 *            m/k=createElement  me=Fragment
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   d/u       MemoryListing|null（load 结果）
 *   h/p       当前打开的记忆行（MemoryRow|null）
 *   f/g       详情 busy（pAn onBusyChange 上报）
 *   y/b       auto_dream.shown 首载快照（boolean|null；V 用 y ?? d.auto_dream.shown）
 *   _/x       错误文案（string|null）
 *   w/C       提示条（string|null）
 *   S/E       键盘焦点游标（number）
 *   I         body 列表 ref（setTimeout(0) 聚焦）；L  load 的 ref 镜像
 *   R         首载标志 ref（首载时记录 autoDreamShown 并初始化游标）
 * 回调清单：
 *   D  刷新 listing（形状校验失败抛错 → Hb）；F  开关切换；z  行选中分发
 *   oe 键盘导航（ArrowDown/ArrowUp/Enter/Escape）
 */

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { Dialog } from "./placeholders"; // tr @272172 —— 通用对话框外壳（占位）
import { styles0c4GDA as Zw } from "../styles";

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** 记忆条目（MEMORY.md/团队记忆等） */
export interface MemoryRow {
  path: string;
  name: string;
  description: string | null;
  /** "memory" 等分类（拼接进 meta） */
  type?: string;
  modified_ms: number;
  [k: string]: unknown;
}

/** instructions 列表中的文件行 */
export interface MemoryFileRow {
  path: string;
  name: string;
  label: string;
  /** project-alt | local | user | project | other（uAn 改写描述） */
  kind: string;
  description?: string;
  [k: string]: unknown;
}

/** 文件夹行 */
export interface MemoryFolderRow {
  path: string;
  label: string;
  description: string;
  [k: string]: unknown;
}

/** load() 返回（D 中做形状校验） */
export interface MemoryListing {
  files: MemoryFileRow[];
  folders: MemoryFolderRow[];
  memories?: MemoryRow[];
  auto_memory: {
    enabled: boolean;
    toggleable: boolean;
    status: string;
    [k: string]: unknown;
  };
  auto_dream: {
    enabled: boolean;
    toggleable: boolean;
    status: string;
    shown: boolean;
    detail?: string;
    [k: string]: unknown;
  };
  [k: string]: unknown;
}

/** onReadMemory 返回的文件内容 */
export interface MemoryFileContent {
  content: string;
  version: unknown;
  editable: boolean;
  [k: string]: unknown;
}

/** onSetSetting 的返回 */
export interface MemorySetSettingReply {
  dialog: MemoryListing;
  unconfirmed?: "output" | "timeout" | "unexpected";
  pending?: boolean;
  [k: string]: unknown;
}

/**
 * 类型放宽 for ChatArea wiring：ChatArea 传入的 kind 为 string、load/各回调
 * 返回值均为 unknown 形状，无法直接满足精确签名；此处放宽为 unknown，
 * 组件入口再窄化回精确形状（仅类型层，运行时逻辑不变）。
 * onOpenFile/onOpenMemory 保持精确（调用方以 (f: unknown) => void 传入，可赋值）。
 */
export interface MemoryDialogProps {
  /** "memory"：项目记忆列表 + 开关；"instructions"：CLAUDE.md 类文件 */
  kind: unknown;
  load: unknown;
  onOpenFile: (row: MemoryFileRow) => void;
  onOpenMemory: (row: MemoryRow) => void;
  onReadMemory: unknown;
  onSaveMemory: unknown;
  onDeleteMemory: unknown;
  onOpenFolder: unknown;
  onSetSetting: unknown;
  onClose: () => void;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/** $Dt 产出的行（kind 判别联合） */
export type MemoryDialogRow =
  | {
      kind: "toggle";
      setting: "autoMemoryEnabled" | "autoDreamEnabled";
      label: string;
      enabled: boolean;
      toggleable: boolean;
      status: string;
      detail: string;
    }
  | { kind: "memory"; row: MemoryRow; meta: string }
  | { kind: "file"; row: MemoryFileRow; description: string }
  | { kind: "folder"; row: MemoryFolderRow };
type MemoryToggleRow = Extract<MemoryDialogRow, { kind: "toggle" }>;

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联
 * ════════════════════════════════════════════════════════════════════ */

// _i @285304（XfsNxw，17 类，styles.ts 未收录 —— 全量内联）
const _i = {
  error: "error_XfsNxw",
  notice: "notice_XfsNxw",
  loading: "loading_XfsNxw",
  body: "body_XfsNxw",
  toggles: "toggles_XfsNxw",
  toggleRow: "toggleRow_XfsNxw",
  inert: "inert_XfsNxw",
  toggleLabel: "toggleLabel_XfsNxw",
  list: "list_XfsNxw",
  item: "item_XfsNxw",
  memoryRow: "memoryRow_XfsNxw",
  memoryHead: "memoryHead_XfsNxw",
  focused: "focused_XfsNxw",
  itemLabel: "itemLabel_XfsNxw",
  toggleDetail: "toggleDetail_XfsNxw",
  itemPath: "itemPath_XfsNxw",
  keys: "keys_XfsNxw",
  detail: "detail_XfsNxw",
  memoryText: "memoryText_XfsNxw",
  linkButton: "linkButton_XfsNxw",
};

// Ee（IHCQeQ @278580）本文件用到的子集
const Ee = {
  formActions: "formActions_IHCQeQ",
  actionButton: "actionButton_IHCQeQ",
  primaryButton: "primaryButton_IHCQeQ",
  dangerButton: "dangerButton_IHCQeQ",
  confirmRemoveRow: "confirmRemoveRow_IHCQeQ",
  confirmRemoveText: "confirmRemoveText_IHCQeQ",
};

/* ════════════════════════════════════════════════════════════════════
 * 模块级辅助（原符号与行号，逻辑 1:1）
 * ════════════════════════════════════════════════════════════════════ */

// Sh @274554 —— 开关（track/thumb；Zw=0c4GDA 样式模块）
const Sh = function Toggle({
  isOn,
  label,
  isLocked,
  tone = "accent",
}: {
  isOn: boolean;
  label?: string;
  isLocked?: boolean;
  tone?: "accent" | "ultracode";
}): ReactNode {
  // 中文注释：ultracode 色调走独立轨道类（trackOnUltracode）
  const trackOn = tone === "ultracode" ? Zw.trackOnUltracode : Zw.trackOn;
  return (
    <div className={`${Zw.toggle} ${isLocked ? Zw.locked : ""}`}>
      {label && <span className={Zw.label}>{label}</span>}
      <div className={`${Zw.track} ${isOn ? trackOn : ""}`}>
        <div className={`${Zw.thumb} ${isOn ? Zw.thumbOn : ""}`} />
      </div>
    </div>
  );
};

// gp @282985 —— unconfirmed 原因 → 文案
function gp(e: "output" | "timeout" | "unexpected", t: string): string {
  switch (e) {
    case "output":
      return `Claude Code's reply was too large to confirm ${t}`;
    case "timeout":
      return `Claude Code took too long to confirm ${t}`;
    case "unexpected":
      return `Claude Code stopped unexpectedly before it could confirm ${t}`;
  }
}

// Zu @178397 —— 不可见字符转义为可见符号（pAn 隐藏字符提示用）
function Zu(e: string): string {
  const t = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2028\u2029]/gu;
  if (!t.test(e)) return e;
  let n = "";
  for (const { segment: i } of new Intl.Segmenter(void 0, {
    granularity: "grapheme",
  }).segment(e)) {
    const o =
      /\p{Extended_Pictographic}|\p{Regional_Indicator}|^[#*0-9]\uFE0F?\u20E3$/u.test(
        i,
      );
    const r =
      /^\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]{1,6}\u{E007F}$/u.test(
        i,
      );
    t.lastIndex = 0;
    n += i.replace(t, (s, a) => {
      if (s === "\n" || s === "\t") return s;
      const l = s.codePointAt(0) ?? 0;
      if (
        o &&
        (s === "\uFE0F" ||
          s === "\uFE0E" ||
          s === "\u20E3" ||
          (s === "\u200D" && a + s.length < i.length) ||
          (r && l >= 917536 && l <= 917631))
      )
        return s;
      if (l === 27) return "\u241B"; // ␛
      if (l < 32) return String.fromCodePoint(9216 + l);
      if (l === 127) return "\u2421"; // ␡
      return `\\u{${l.toString(16).toUpperCase()}}`;
    });
  }
  return n;
}

// bp @285225 —— 展示净化：剥控制/格式字符，空白族归一为空格
function bp(e: string): string {
  return e
    .replace(
      /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/gu,
      "",
    )
    .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/gu, " ");
}

// Hb @285233 —— 错误 → 单行净化文案
function Hb(e: unknown): string {
  const t = e instanceof Error ? e.message : String(e);
  return bp(t.replace(/[ \t]*[\t\v\f\n\r\u0085\u2028\u2029]+[ \t]*/g, " "));
}

// uAn @285216 —— 文件行 kind → 描述
function uAn(e: { kind?: string; description?: string }): string {
  switch (e.kind) {
    case "project-alt":
      return "Alternate project file";
    case "local":
      return "Local, not checked in";
    case "user":
    case "project":
    case "other":
      return e.description ?? "";
  }
  return e.description ?? "";
}

// aTe @285246 —— 相对时间（today/yesterday/N days/weeks/months/years）
function aTe(e: number, t: number = Date.now()): string {
  const n = Math.max(0, Math.floor((t - e) / 86400000));
  if (n === 0) return "today";
  if (n === 1) return "yesterday";
  if (n < 14) return `${n} days ago`;
  if (n < 60) return `${Math.floor(n / 7)} weeks ago`;
  if (n < 365) return `${Math.floor(n / 30)} months ago`;
  const i = Math.floor(n / 365);
  return i === 1 ? "1 year ago" : `${i} years ago`;
}

// HDt @285093 —— NFC + 小写（团队文件夹判定用）
function HDt(e: string): string {
  return e.normalize("NFC").toLowerCase();
}

// GW @285097 —— 是否 MEMORY.md
function GW(e: { name: string }): boolean {
  return e.name === "MEMORY.md";
}

// WDt @285099 —— 是否团队目录（team/ 前缀，\ 也算）
function WDt(e: { name: string }): boolean {
  return /^team[\/\\]/.test(HDt(e.name));
}

// UDt @285105 —— 取原文换行风格（\r\n 或 \n）
function UDt(e: string): string {
  const t = e.indexOf("\n");
  return t > 0 && e[t - 1] === "\r" ? "\r\n" : "\n";
}

// VDt @285114 —— 按原文换行风格重排
function VDt(e: string, t: string): string {
  return e.replace(/\r?\n/g, t);
}

// $Dt @285262 —— listing → 行列表（instructions 分支 + memory 分支）
function $Dt(
  e: MemoryListing,
  t: boolean,
  n: "memory" | "instructions",
  i: number = Date.now(),
): MemoryDialogRow[] {
  // instructions：仅文件行
  if (n === "instructions")
    return e.files.map((s) => ({
      kind: "file" as const,
      row: { ...s, label: bp(s.label) },
      description: bp(uAn(s)),
    }));
  // memory：Auto-memory 开关恒在；auto_dream.shown 时追加 Auto-dream
  const o: MemoryDialogRow[] = [
    {
      kind: "toggle",
      setting: "autoMemoryEnabled",
      label: "Auto-memory",
      enabled: e.auto_memory.enabled,
      toggleable: e.auto_memory.toggleable,
      status: bp(e.auto_memory.status),
      detail: "",
    },
  ];
  if (t)
    o.push({
      kind: "toggle",
      setting: "autoDreamEnabled",
      label: "Auto-dream",
      enabled: e.auto_dream.enabled,
      toggleable: e.auto_dream.toggleable,
      status: bp(e.auto_dream.status),
      detail: bp(e.auto_dream.detail ?? ""),
    });
  const r = Array.isArray(e.memories) ? e.memories : [];
  return [
    ...o,
    ...r.map(
      (s): MemoryDialogRow => ({
        kind: "memory",
        row: {
          ...s,
          name: bp(s.name),
          description: s.description === null ? null : bp(s.description),
        },
        meta: [bp(s.type ?? ""), aTe(s.modified_ms, i)]
          .filter(Boolean)
          .join(" · "),
      }),
    ),
    ...e.folders.map(
      (s): MemoryDialogRow => ({
        kind: "folder",
        row: { ...s, label: bp(s.label), description: bp(s.description) },
      }),
    ),
  ];
}

/* ════════════════════════════════════════════════════════════════════
 * $W → ConfirmRemoveControl —— 两段式删除确认（@282918，1:1）
 * ════════════════════════════════════════════════════════════════════ */
function ConfirmRemoveControl({
  confirmText: e,
  disabled: t,
  removing: n,
  onRemove: i,
  label: o = "Remove",
  confirmLabel: r = "Confirm remove",
  busyLabel: s = "Removing…",
}: {
  confirmText: string;
  disabled?: boolean;
  removing?: boolean;
  onRemove: () => void;
  label?: string;
  confirmLabel?: string;
  busyLabel?: string;
}) {
  const [a, l] = useState(false); // 是否已展开确认
  if (!a)
    return (
      <button
        className={`${Ee.actionButton} ${Ee.dangerButton}`}
        onClick={() => l(true)}
        disabled={t}
      >
        {o}
      </button>
    );
  return (
    <div className={Ee.confirmRemoveRow}>
      <span className={Ee.confirmRemoveText}>{e}</span>
      <button
        className={`${Ee.actionButton} ${Ee.dangerButton}`}
        onClick={i}
        disabled={t}
      >
        {n ? s : r}
      </button>
      <button
        className={Ee.actionButton}
        onClick={() => l(false)}
        disabled={t}
      >
        Cancel
      </button>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * pAn → MemoryEditor —— 记忆详情编辑器（@285609，1:1）
 * ════════════════════════════════════════════════════════════════════ */
function MemoryEditor({
  row: e,
  read: t,
  save: n,
  remove: i,
  openInEditor: o,
  onBack: r,
  onChanged: s,
  onBusyChange: a,
}: {
  row: MemoryRow;
  read: () => Promise<MemoryFileContent>;
  save: (
    content: string,
    version: unknown,
  ) => Promise<MemoryFileContent>;
  remove: (version: unknown) => Promise<unknown>;
  openInEditor: () => void;
  onBack: () => void;
  onChanged: () => Promise<void> | void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [l, c] = useState<MemoryFileContent | null>(null); // 读到的文件
  const [d, u] = useState<string | null>(null); // 编辑缓冲（非空=编辑中）
  const [h, p] = useState<string | null>(null); // 读/写错误
  const [f, g] = useState<"saving" | "deleting" | null>(null); // busy
  const y = useRef<HTMLTextAreaElement | null>(null); // textarea ref
  const b = useRef<HTMLDivElement | null>(null); // 容器 ref（聚焦用）
  const _ = useRef<() => Promise<MemoryFileContent>>(t); // read 镜像
  _.current = t;

  // x —— 读取文件（成功清错误）
  const x = useCallback(async () => {
    try {
      c(await _.current());
      p(null);
    } catch (z) {
      p(Hb(z));
    }
  }, []);
  useEffect(() => {
    x();
  }, [x]);

  const w = d !== null; // 编辑中
  // 焦点：编辑中 → textarea；否则容器（busy 期间不抢焦点）
  useEffect(() => {
    if (f !== null) return;
    if (w) y.current?.focus();
    else b.current?.focus();
  }, [w, f]);
  // busy 状态上报给对话框（用于禁止关闭）
  useEffect(() => {
    a(f !== null);
  }, [f, a]);

  const C = [bp(e.type ?? ""), aTe(e.modified_ms)].filter(Boolean).join(" · ");
  const S = d !== null && l !== null;
  const E = l === null ? null : l.content.replace(/\r\n/g, "\n"); // \r\n → \n
  const I = S && d !== E; // 有未保存改动
  const L = E === null ? null : E.replace(/^\ufeff/, ""); // 剥 BOM 后展示
  const R = L === null ? null : Zu(L); // 隐藏字符可视化
  const D = R !== null && R !== L; // 是否含隐藏字符

  // V —— 保存：按原文换行风格写回；结果强制 editable=true
  async function V() {
    if (!S || !I || f !== null) return;
    g("saving");
    p(null);
    try {
      // S = d!==null && l!==null 的别名条件收窄保证 d/l 非空
      const z = await n(VDt(d, UDt(l.content)), l.version);
      c(() => ({ ...z, editable: true })); // 源码即 updater 形式（忽略 prev）
      u(null);
    } catch (z) {
      p(Hb(z));
      g(null);
      return;
    }
    g(null);
    await s();
  }

  // q —— 删除（成功后返回列表并刷新）
  async function q() {
    if (l === null || f !== null) return;
    g("deleting");
    p(null);
    try {
      await i(l.version);
      r();
      await s();
    } catch (z) {
      p(Hb(z));
      g(null);
    }
  }

  // F —— Esc 分层：busy 忽略 → 编辑中退出编辑 → 否则返回列表
  function F(z: ReactKeyboardEvent<HTMLDivElement>) {
    if (z.key !== "Escape") return;
    z.preventDefault();
    z.stopPropagation();
    if (f !== null) return;
    if (S) u(null);
    else r();
  }

  return (
    <div className={_i.detail} ref={b} tabIndex={-1} onKeyDown={F}>
      {C && <div className={_i.itemPath}>{C}</div>}
      {h && (
        <div className={_i.error} role="alert">
          {h}{" "}
          <button
            className={_i.linkButton}
            onClick={() => void x()}
            disabled={f !== null}
          >
            {S ? "Reload and keep my edits" : "Reload"}
          </button>
        </div>
      )}
      {l === null && !h && <p className={_i.loading}>Loading…</p>}
      {S ? (
        <textarea
          ref={y}
          className={_i.memoryText}
          value={d}
          rows={12}
          spellCheck={false}
          aria-label={`${bp(e.name)} text`}
          onChange={(z) => u(z.target.value)}
          disabled={f !== null}
        />
      ) : (
        l !== null && (
          <pre className={_i.memoryText} tabIndex={0}>
            {R}
          </pre>
        )
      )}
      {/* 隐藏字符提示：可视化展示且文件保持原样 */}
      {D && !S && (
        <p className={_i.loading}>
          This memory contains hidden characters. They are spelled out above
          and kept in the file.
        </p>
      )}
      {l !== null && !l.editable && !S && (
        <p className={_i.loading}>
          This file is not plain text, so it can only be edited in the editor.
        </p>
      )}
      {(l !== null || h !== null) && (
        <div className={Ee.formActions}>
          {S ? (
            <Fragment>
              <button
                className={`${Ee.actionButton} ${Ee.primaryButton}`}
                onClick={() => void V()}
                disabled={!I || f !== null}
              >
                {f === "saving" ? "Saving…" : "Save"}
              </button>
              <button
                className={Ee.actionButton}
                onClick={() => u(null)}
                disabled={f !== null}
              >
                Cancel
              </button>
            </Fragment>
          ) : (
            <Fragment>
              <button
                className={`${Ee.actionButton} ${Ee.primaryButton}`}
                onClick={() => u(E)}
                disabled={l === null || !l.editable || f !== null}
              >
                Edit
              </button>
              <button
                className={Ee.actionButton}
                onClick={o}
                disabled={f !== null}
              >
                Open in editor
              </button>
              {/* MEMORY.md 与团队目录不可删除 */}
              {l !== null && !GW(e) && !WDt(e) && (
                <ConfirmRemoveControl
                  label="Delete"
                  confirmLabel="Confirm delete"
                  busyLabel="Deleting…"
                  confirmText={`Delete ${bp(e.name)}? This cannot be undone.`}
                  disabled={f !== null}
                  removing={f === "deleting"}
                  onRemove={() => void q()}
                />
              )}
            </Fragment>
          )}
        </div>
      )}
      <p className={_i.keys}>
        <kbd>Esc</kbd> {S ? "to stop editing" : "to go back"}
      </p>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * jDt → MemoryDialog
 * ════════════════════════════════════════════════════════════════════ */
export function MemoryDialog({
  kind: eUnknown,
  load: tUnknown,
  onOpenFile: n,
  onOpenMemory: i,
  onReadMemory: oUnknown,
  onSaveMemory: rUnknown,
  onDeleteMemory: sUnknown,
  onOpenFolder: aUnknown,
  onSetSetting: lUnknown,
  onClose: c,
}: MemoryDialogProps) {
  // 类型放宽 for ChatArea wiring：内部窄化回精确形状（仅类型断言，运行时逻辑不变）
  const e = eUnknown as "memory" | "instructions";
  const t = tUnknown as () => Promise<MemoryListing>;
  const o = oUnknown as (row: MemoryRow) => Promise<MemoryFileContent>;
  const r = rUnknown as (
    row: MemoryRow,
    content: string,
    version: unknown,
  ) => Promise<MemoryFileContent>;
  const s = sUnknown as (row: MemoryRow, version: unknown) => Promise<unknown>;
  const a = aUnknown as (row: MemoryFolderRow) => Promise<unknown>;
  const l = lUnknown as (
    setting: "autoMemoryEnabled" | "autoDreamEnabled",
    enabled: boolean,
  ) => Promise<MemorySetSettingReply>;
  const [d, u] = useState<MemoryListing | null>(null); // listing
  const [h, p] = useState<MemoryRow | null>(null); // 打开的记忆
  const [f, g] = useState(false); // 详情 busy
  const [y, b] = useState<boolean | null>(null); // autoDreamShown 快照
  const [_, x] = useState<string | null>(null); // 错误
  const [w, C] = useState<string | null>(null); // 提示
  const [S, E] = useState(0); // 键盘游标
  const I = useRef<HTMLDivElement | null>(null); // body 列表 ref
  const L = useRef<() => Promise<MemoryListing>>(t); // load 镜像
  L.current = t;
  const R = useRef(false); // 首载标志

  // D —— 刷新 listing（形状校验；首载记录 autoDreamShown + 初始化游标）
  const D = useCallback(async () => {
    try {
      const Q = await L.current();
      if (
        !Array.isArray(Q.files) ||
        !Array.isArray(Q.folders) ||
        !Q.auto_memory ||
        !Q.auto_dream
      )
        throw Error("The memory dialog reply was not in the expected shape");
      u(Q);
      if (!R.current) {
        R.current = true;
        b(Q.auto_dream.shown);
        E(e === "memory" ? (Q.auto_dream.shown ? 2 : 1) : 0);
      }
    } catch (Q) {
      x(Hb(Q));
    }
  }, [e]);

  useEffect(() => {
    D();
  }, [D]);
  // 列表态时异步聚焦 body（详情态不抢焦点）
  useEffect(() => {
    if (h !== null) return;
    const Q = setTimeout((de) => de.current?.focus(), 0, I);
    return () => clearTimeout(Q);
  }, [h]);

  // V —— 当前行列表（listing 未到时为空；源码为普通表达式，非 useMemo）
  const V: MemoryDialogRow[] = d ? $Dt(d, y ?? d.auto_dream.shown, e) : [];
  const q = Math.min(S, Math.max(V.length - 1, 0));

  // F —— 开关切换（乐观更新 → 服务端结果；失败回滚并报错）
  async function F(Q: MemoryToggleRow) {
    if (!Q.toggleable || !d) return;
    const de = !Q.enabled;
    u({
      ...d,
      ...(Q.setting === "autoMemoryEnabled"
        ? { auto_memory: { ...d.auto_memory, enabled: de } }
        : { auto_dream: { ...d.auto_dream, enabled: de } }),
    });
    let U: string | null = null;
    try {
      const We = await l(Q.setting, de);
      u(We.dialog);
      C(
        We.unconfirmed
          ? `${gp(We.unconfirmed, "the change")}, and this session still shows the previous value. The switch shows what this session has now; try again, or reopen this dialog to check.`
          : We.pending
            ? "Saved to your user settings, but this session still shows the previous value. A project or managed setting may be overriding it, or the session hasn't picked the change up yet."
            : null,
      );
    } catch (We) {
      U = Hb(We);
      await D();
    }
    if (U !== null) x(U);
  }

  // z —— 行选中分发（toggle/file/memory/folder）
  function z(Q: MemoryDialogRow) {
    x(null);
    C(null);
    switch (Q.kind) {
      case "toggle":
        void F(Q);
        return;
      case "file":
        n(Q.row);
        return;
      case "memory":
        p(Q.row);
        return;
      case "folder":
        a(Q.row).catch((de) => {
          x(Hb(de));
        });
        return;
    }
  }

  // oe —— 键盘导航：↓↑ 移动游标，Enter 选中，Esc 关闭对话框
  function oe(Q: ReactKeyboardEvent<HTMLDivElement>) {
    if (Q.key === "ArrowDown") {
      Q.preventDefault();
      E(Math.min(q + 1, Math.max(V.length - 1, 0)));
    } else if (Q.key === "ArrowUp") {
      Q.preventDefault();
      E(Math.max(q - 1, 0));
    } else if (Q.key === "Enter") {
      Q.preventDefault();
      const de = V[q];
      if (de) z(de);
    } else if (Q.key === "Escape") {
      Q.preventDefault();
      Q.stopPropagation();
      c();
    }
  }

  const te = V.filter((Q) => Q.kind === "toggle"); // 开关行
  const pe = V.filter((Q) => Q.kind === "memory"); // 记忆行
  const X = V.filter((Q) => Q.kind === "file" || Q.kind === "folder"); // 文件/文件夹
  const O = e === "memory" ? "Memory" : "Instructions";

  // —— 详情视图：pAn 编辑器（busy 时禁止返回/点击遮罩关闭）——
  if (h !== null)
    return (
      <Dialog
        title={bp(h.name)}
        onClose={c}
        onBack={f ? () => {} : () => p(null)}
        showCloseButton={true}
        closeOnClickOutside={!f}
        maxWidth={480}
      >
        {_ && <div className={_i.error} role="alert">{_}</div>}
        <MemoryEditor
          key={h.path}
          row={d?.memories?.find((Q) => Q.path === h.path) ?? h}
          read={() => o(h)}
          save={(Q, de) => r(h, Q, de)}
          remove={(Q) => s(h, Q)}
          openInEditor={() => i(h)}
          onBack={() => p(null)}
          onChanged={D}
          onBusyChange={g}
        />
      </Dialog>
    );

  // —— 列表视图 ——
  return (
    <Dialog
      title={O}
      onClose={c}
      showCloseButton={true}
      closeOnClickOutside={true}
      maxWidth={480}
    >
      {_ && <div className={_i.error} role="alert">{_}</div>}
      {w && <div className={_i.notice} role="status">{w}</div>}
      {!d && !_ && <p className={_i.loading}>Loading…</p>}
      <div
        className={_i.body}
        ref={I}
        tabIndex={0}
        onKeyDown={oe}
        role="listbox"
        aria-label={O}
      >
        {/* 开关区 */}
        {te.length > 0 && (
          <div className={_i.toggles}>
            {te.map((Q, de) => (
              <div
                key={Q.setting}
                className={[
                  _i.toggleRow,
                  de === q ? _i.focused : "",
                  Q.toggleable ? "" : _i.inert,
                ].join(" ")}
                role="option"
                aria-selected={de === q}
                aria-disabled={!Q.toggleable}
                onClick={() => z(Q)}
                onMouseMove={() => E(de)}
              >
                <span className={_i.toggleLabel}>{Q.label}</span>
                {Q.toggleable ? (
                  <Fragment>
                    {Q.detail && (
                      <span className={_i.toggleDetail}>{Q.detail}</span>
                    )}
                    <Sh isOn={Q.enabled} />
                  </Fragment>
                ) : (
                  <span className={_i.toggleDetail}>{Q.status}</span>
                )}
              </div>
            ))}
          </div>
        )}
        {/* 记忆列表 */}
        {pe.length > 0 && (
          <ul className={_i.list}>
            {pe.map((Q, de) => {
              const U = te.length + de;
              return (
                <li
                  key={`memory:${Q.row.path}`}
                  className={`${_i.item} ${_i.memoryRow} ${U === q ? _i.focused : ""}`}
                  role="option"
                  aria-selected={U === q}
                  onClick={() => z(Q)}
                  onMouseMove={() => E(U)}
                >
                  <div className={_i.memoryHead}>
                    <div className={_i.itemLabel}>{Q.row.name}</div>
                    <div className={_i.itemPath}>{Q.meta}</div>
                  </div>
                  {Q.row.description && (
                    <div className={_i.itemPath}>{Q.row.description}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {/* 空记忆态（仅 memory 且 files 已载入） */}
        {e === "memory" && Array.isArray(d?.memories) && pe.length === 0 && (
          <p className={_i.loading}>No memories saved for this project yet.</p>
        )}
        {/* 文件/文件夹列表 */}
        {X.length > 0 && (
          <ul className={_i.list}>
            {X.map((Q, de) => {
              const U = te.length + pe.length + de;
              const We = Q.row.label;
              const Ue = Q.kind === "file" ? Q.description : Q.row.description;
              return (
                <li
                  key={`${Q.kind}:${Q.row.path}`}
                  className={`${_i.item} ${U === q ? _i.focused : ""}`}
                  role="option"
                  aria-selected={U === q}
                  onClick={() => z(Q)}
                  onMouseMove={() => E(U)}
                >
                  <div className={_i.itemLabel}>{We}</div>
                  {Ue && <div className={_i.itemPath}>{Ue}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className={_i.keys}>
        <kbd>↑</kbd>
        <kbd>↓</kbd>
        {" to navigate · "}
        <kbd>Enter</kbd>
        {" to select · "}
        <kbd>Esc</kbd>{" "}
        {"to close"}
      </p>
    </Dialog>
  );
}
