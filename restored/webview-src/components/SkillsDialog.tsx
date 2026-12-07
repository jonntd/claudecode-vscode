/**
 * SkillsDialog —— Slash commands / Skills 对话框（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号，JSX 1:1 全量翻译）：
 *   pFt @302983-303052  对话框本体：过滤输入（$ae）+ 命令列表（XOn）+
 *                       skills 状态切换（load 初次拉取 → onSetState 循环下一个状态）。
 *   XOn @303058-303183  命令列表渲染：无结果 → emptyState；每条命令一行按钮，
 *                       命中的 skill 附状态按钮/锁定标签（l）；未命中命令的
 *                       advertised skill 以 inert 行追加（extraSkillRows）。
 *   hFt @303054         错误 → Ip 转义文案
 * 辅助：WRe/pU/cFt/URe @302906（状态环/标题/说明/锁定原因表）、dFt @302929
 *       （状态循环 next）、KOn @302932（命令↔skill 匹配，alias 精确名优先）、
 *       VRe @302941（命令的命中 skill）、uFt @302957（未命中命令的 skill 行）、
 *       $Re @302969（"source · ~N tokens"）、ZOn @302977（按 section 取命令）、
 *       qRe @302981（去前导 /）、YOn @302985（label/描述/别名过滤）、
 *       qW @283977（子串匹配）、_We/J9/C$t @186265-186292（token 数 compact 格式）、
 *       Lt/Ay/KWt @178733（bidi 转义）、Zu/Ip @178397（不可见字符可见化）、
 *       gp @282985（unconfirmed 文案）。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect  ut=useCallback
 *            At=useMemo  Fg=useSyncExternalStore（命令注册表版本订阅）
 *            Dt=useSignals  me/na=Fragment  m/k=createElement
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   o/r       过滤词（useState ""）
 *   s/a       skills 行列表（useState null；load 后为数组或 undefined）
 *   l/c       加载/切换失败文案（useState null）
 *   d/u       切换结果提示（useState null）
 *   h/p       正在保存的 skill 名（useState null）
 *   f         skills 控制器 ref 镜像（渲染期同步 f.current = i）
 *   g         async 切换回调（乐观更新 s，失败回滚 load）
 *   y/b       useSyncExternalStore 的 getSnapshot/subscribe（订阅 e.version）
 *   _         是否有过滤词、x  section 命令、w  未命中命令的 skill 行、
 *             C  过滤后的 w
 *
 * 依赖：tr → placeholders.Dialog；$ae @284289 → placeholders.McpServerFilterInput；
 *       样式：bf（HPzOag，9 类）@302973 已收录于 styles.ts 的 stylesHPzOag；
 *       _i（XfsNxw，20 类）@285304 已收录于 styles.ts 的 sandboxDialog。
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Dialog, McpServerFilterInput as $ae } from "./placeholders";
import { stylesHPzOag as bf, sandboxDialog as _i } from "../styles";

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** skill 状态（WRe @302906 顺序即切换环） */
export type SkillState = "on" | "name-only" | "user-invocable-only" | "off";

/** skill 锁定来源（URe @302923 文案表键） */
export type SkillLockedBy =
  | "plugin"
  | "author"
  | "policy"
  | "flag"
  | "reserved-name";

/** 命令注册表的一条 slash 命令 */
export interface CommandInfo {
  id: string;
  label: string;
  labelSuffix?: string;
  description?: string;
  /** 命令来源（origin !== undefined 时在行内展示） */
  origin?: string;
  aliases?: string[];
  [k: string]: unknown;
}

/** 一条 skill 的可编辑行信息 */
export interface SkillRow {
  name: string;
  display_name: string;
  /** 过滤词会匹配该字段（pFt 的 C 过滤） */
  description?: string;
  state: SkillState;
  locked_by?: SkillLockedBy;
  source: string;
  tokens: number;
  /** 仅 advertised 的 skill 会参与命令匹配（VRe 过滤） */
  advertised: boolean;
  [k: string]: unknown;
}

/** 命令注册表（pFt 所需子集） */
export interface CommandRegistryLike {
  /** 订阅版本号（useSyncExternalStore 的快照标识） */
  version: unknown;
  subscribe: (listener: () => void) => () => void;
  getCommandsBySection: (hasFilter: boolean) => Record<string, CommandInfo[]>;
  // TODO: 其余注册表能力待按调用方补充
  [k: string]: unknown;
}

/** skills 控制器（AppShell 传入） */
export interface SkillsController {
  load: () => Promise<{ skills?: SkillRow[] }>;
  onSetState: (skill: SkillRow, state: SkillState) => Promise<SkillSetReply>;
  [k: string]: unknown;
}

/** onSetState 回复 */
export interface SkillSetReply {
  dialog: { skills?: SkillRow[] };
  unconfirmed?: "output" | "timeout" | "unexpected";
  pending?: boolean;
  [k: string]: unknown;
}

export interface SkillsDialogProps {
  commandRegistry: CommandRegistryLike;
  /** 传入才显示状态切换按钮（onSetSkillState 为 undefined 时按钮禁用） */
  skills?: SkillsController;
  onSelect: (command: CommandInfo) => void;
  onClose: () => void;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/* ════════════════════════════════════════════════════════════════════
 * 模块级辅助（原符号与行号，逻辑 1:1）
 * ════════════════════════════════════════════════════════════════════ */

// KWt @178733 —— bidi 控制字符
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

// Ay @178746 —— 递归字符串变换
function Ay(e: unknown, t: (s: string) => string, n = false): unknown {
  if (typeof e === "string") return t(e);
  if (Array.isArray(e)) return e.map((i) => Ay(i, t, n));
  if (e !== null && typeof e === "object") {
    const i: Record<string, unknown> = {};
    for (const [o, r] of Object.entries(e))
      Object.defineProperty(i, n ? t(o) : o, {
        value: Ay(r, t, n),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    return i;
  }
  return e;
}

// Lt @178734 —— bidi 控制字符 → \uXXXX 转义（递归）
function Lt(e: string): string {
  return Ay(e, (t) =>
    t.replace(
      KWt,
      (n) =>
        `\\u${(n.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`,
    ),
  ) as string;
}

// Zu @178397 —— 不可见字符转义为可见符号（保留 emoji/键帽/旗标）
function Zu(e: string): string {
  const t = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2028\u2029]/gu;
  if (!t.test(e)) return e;
  let n = "";
  for (const { segment: i } of new Intl.Segmenter(undefined, {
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
    n += i.replace(t, (s: string, a: number) => {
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

// Ip @178439 —— Zu 之后换行/制表符也转义成可见符号
function Ip(e: string): string {
  // 原体 @178440: \n → ␤(U+2424 SYMBOL FOR NEWLINE)、\t → ␉(U+2409)
  return Zu(e).replace(/\n/g, "\u2424").replace(/\t/g, "\u2409");
}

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

// J9 @186265 —— 数字 compact 格式化（en-US，小写）
export function J9(e: number): string {
  const t = typeof e === "number" ? e : Number.NaN;
  const n = t >= 1000;
  const x$t = {
    notation: "compact",
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  } as const;
  const w$t = {
    notation: "compact",
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  } as const;
  return new Intl.NumberFormat("en-US", n ? x$t : w$t)
    .format(t)
    .toLowerCase();
}

// C$t @186272 —— J9 后去掉 ".0"
function C$t(e: number): string {
  return J9(e).replace(".0", "");
}

// _We @186289 —— token 数展示（< 20 或 ~10 位对齐）
function _We(e: number): string {
  if (e < 20) return "< 20";
  return `~${C$t(Math.round(e / 10) * 10)}`;
}

// qW @283977 —— 查询词对多个候选字段的子串匹配（空查询恒真）
function qW(e: string, ...t: Array<string | undefined>): boolean {
  const n = e.trim().toLowerCase();
  if (n.length === 0) return true;
  return t.some((i) => i?.toLowerCase().includes(n) ?? false);
}

// WRe @302906 —— skill 状态切换环
const WRe: SkillState[] = ["on", "name-only", "user-invocable-only", "off"];
// pU @302907 —— 状态短文案
const pU: Record<SkillState, string> = {
  on: "On",
  "name-only": "Name only",
  "user-invocable-only": "User only",
  off: "Off",
};
// cFt @302912 —— 状态完整说明（title）
const cFt: Record<SkillState, string> = {
  on: "Listed for Claude, and yours to invoke",
  "name-only": "Listed for Claude by name only, without its description",
  "user-invocable-only": "Yours to invoke; Claude does not see it",
  off: "Hidden from Claude and from the command list",
};
// URe @302917 —— 锁定原因（title/aria-label）
const URe: Record<SkillLockedBy, string> = {
  plugin: "Managed with its plugin",
  author: "Set in the skill's own file",
  policy: "Set by a higher-priority configuration",
  flag: "Set by a higher-priority configuration",
  "reserved-name":
    "Settings can't store an entry with this name; rename the skill's folder or file to configure it",
};

// dFt @302929 —— 状态环的下一状态
function dFt(e: SkillState): SkillState {
  return WRe[(WRe.indexOf(e) + 1) % WRe.length];
}

// KOn @302932 —— 命令 ↔ skill 匹配（alias 名 → 精确名 → display_name，唯一命中才返回）
function KOn(e: CommandInfo, t: SkillRow[]): SkillRow | undefined {
  if (!e.label.startsWith("/")) return;
  const n = e.label.slice(1);
  const i = e.aliases?.filter((o) => o.includes(":"));
  for (const o of [
    t.filter((r) => i?.includes(Lt(r.name))),
    t.filter((r) => Lt(r.name) === n),
    t.filter((r) => !r.name.includes(":") && r.display_name === n),
  ]) {
    if (o.length === 1) return o[0];
    if (o.length > 1) return;
  }
  return;
}

// VRe @302941 —— 命令命中的 skill（仅 advertised 候选）
function VRe(e: CommandInfo, t: SkillRow[] | undefined): SkillRow | undefined {
  if (t === undefined) return;
  return KOn(
    e,
    t.filter((n) => n.advertised),
  );
}

// uFt @302957 —— 未与任何命令匹配上的 advertised skill（追加为 inert 行）
function uFt(e: CommandInfo[], t: SkillRow[] | undefined): SkillRow[] {
  if (t === undefined) return [];
  const n = new Set(e.map((i) => VRe(i, t)).filter(Boolean));
  return t.filter((i) => !n.has(i));
}

// $Re @302969 —— skill 行的 "source · ~N tokens" 摘要
function $Re(e: SkillRow): string {
  return `${e.source} · ${_We(e.tokens)} tokens`;
}

// ZOn @302977 —— 按 section 取命令（默认无过滤）
function ZOn(e: CommandRegistryLike, t = false): CommandInfo[] {
  return e.getCommandsBySection(t)["Slash Commands"] ?? [];
}

// qRe @302981 —— 去掉前导 "/"（trim 后）
function qRe(e: string): string {
  const t = e.trim();
  return t.startsWith("/") ? t.slice(1) : t;
}

// YOn @302985 —— 按 label/描述/别名过滤命令
function YOn(e: CommandInfo[], t: string): CommandInfo[] {
  const n = qRe(t);
  return e.filter((i) =>
    qW(n, i.label, i.description, ...(i.aliases ?? [])),
  );
}

/* ════════════════════════════════════════════════════════════════════
 * hFt @303054 —— 错误 → 转义文案
 * ════════════════════════════════════════════════════════════════════ */
function hFt(e: unknown): string {
  return Ip(e instanceof Error ? e.message : String(e));
}

/* ════════════════════════════════════════════════════════════════════
 * XOn → CommandList @303058 —— 命令列表
 * ════════════════════════════════════════════════════════════════════ */
function XOn({
  commands: e,
  emptyMessage: t,
  onSelect: n,
  skillRows: i,
  extraSkillRows: o = [],
  skillBusy: r = null,
  onSetSkillState: s,
}: {
  commands: CommandInfo[];
  emptyMessage: string;
  onSelect: (command: CommandInfo) => void;
  skillRows?: SkillRow[];
  extraSkillRows?: SkillRow[];
  skillBusy?: string | null;
  onSetSkillState?: (skill: SkillRow) => void;
}) {
  // 无命令且无追加 skill 行 → 空态
  if (e.length === 0 && o.length === 0)
    return (
      <div className={bf.emptyState}>
        <p>{t}</p>
      </div>
    );
  // 追加行显示名：display_name 与其他行重名时用内部名，避免歧义
  const a = (c: SkillRow) =>
    Lt(
      o.some((d) => d !== c && d.display_name === c.display_name)
        ? c.name
        : c.display_name,
    );
  // 状态按钮 / 锁定标签（c=skill 行，d=显示名前缀）
  const l = (c: SkillRow, d: string) => {
    const u = c.locked_by;
    return u ? (
      <span
        className={bf.skillLock}
        title={URe[u]}
        aria-label={`${d}: ${pU[c.state]}, locked. ${URe[u]}`}
      >
        {pU[c.state]} · locked
      </span>
    ) : (
      <button
        type="button"
        className={bf.skillState}
        data-state={c.state}
        title={`${cFt[c.state]}. Click to change.`}
        aria-label={`${d}: ${pU[c.state]}`}
        disabled={s === undefined || r !== null}
        onClick={() => s?.(c)}
      >
        {r === c.name ? "Saving…" : pU[c.state]}
      </button>
    );
  };
  return (
    <div className={bf.commandList}>
      {e.map((c) => {
        const d = VRe(c, i);
        const u = (
          // 原体 @303122-303149 按钮自身带 key。缺了它,未命中 skill 的分支(!d)直接返回
          // 无 key 元素 → 列表按索引复用,过滤词变化时 DOM 跨命令错位。
          <button
            key={c.id}
            type="button"
            className={bf.commandItem}
            onClick={() => n(c)}
            title={c.description}
          >
            <span className={bf.commandName}>
              {c.label}
              {c.labelSuffix}
            </span>
            {c.origin !== undefined ? (
              <span className={bf.commandDescription}>{c.origin}</span>
            ) : null}
            {null}
            {d && (
              <span className={bf.commandDescription}>{Ip($Re(d))}</span>
            )}
          </button>
        );
        // 未命中 skill → 纯命令按钮
        if (!d) return u;
        // 命中 → 命令行 + 状态按钮/锁定标签
        return (
          <div key={c.id} className={bf.skillRow}>
            {u}
            {l(d, c.label)}
          </div>
        );
      })}
      {o.map((c) => (
        <div key={`skill-${c.name}`} className={bf.skillRow}>
          <div className={`${bf.commandItem} ${bf.inertItem}`}>
            <span className={bf.commandName}>{Ip(`/${a(c)}`)}</span>
            {null}
            <span className={bf.commandDescription}>{Ip($Re(c))}</span>
          </div>
          {l(c, `/${a(c)}`)}
        </div>
      ))}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * pFt → SkillsDialog @302983 —— 对话框本体
 * ════════════════════════════════════════════════════════════════════ */
export function SkillsDialog(props: unknown) {
  const {
  commandRegistry: e,
  onSelect: t,
  onClose: n,
  skills: i,
} = props as SkillsDialogProps;
  const [o, r] = useState(""); // 过滤词
  const [s, a] = useState<SkillRow[] | null | undefined>(null); // skills 行
  const [l, c] = useState<string | null>(null); // 失败文案
  const [d, u] = useState<string | null>(null); // 切换结果提示
  const [h, p] = useState<string | null>(null); // 正在保存的 skill 名
  const f = useRef<SkillsController | undefined>(i); // skills 控制器 ref 镜像
  f.current = i;

  // 挂载时拉取一次 skills（卸载后丢弃结果）
  useEffect(() => {
    const S = f.current;
    if (!S) return;
    let E = false;
    return (
      S.load().then(
        (I) => {
          if (!E) a(Array.isArray(I.skills) ? I.skills : []);
        },
        (I: unknown) => {
          if (!E) c(hFt(I));
        },
      ),
      () => {
        E = true;
      }
    );
  }, []);

  // g —— 切换 skill 状态：乐观更新 → onSetState → 提示/回滚
  async function g(S: SkillRow) {
    const E = f.current;
    if (!E || h !== null) return;
    const I = dFt(S.state);
    c(null);
    u(null);
    p(S.name);
    a(
      (L) =>
        L?.map((R) => (R.name === S.name ? { ...R, state: I } : R)) ?? L,
    );
    try {
      const L = await E.onSetState(S, I);
      a(L.dialog.skills);
      u(
        L.unconfirmed
          ? `${gp(L.unconfirmed, "the change")}, and this session still shows the previous state. Try again, or reopen this dialog to check.`
          : L.pending
            ? "Saved, but this session still shows the previous state. It may not have picked the change up yet; reopen this dialog to check."
            : null,
      );
    } catch (L) {
      c(hFt(L));
      // 失败回滚：重新 load（静默失败）
      await E.load().then(
        (R) => a(R.skills),
        () => {},
      );
    } finally {
      p(null);
    }
  }

  // y/b —— useSyncExternalStore：订阅命令注册表版本（保持列表刷新）
  const y = useCallback(() => e.version, [e]);
  const b = useCallback((S: () => void) => e.subscribe(S), [e]);
  useSyncExternalStore(b, y, y);

  // 是否有过滤词（有过滤词时走不同的空态文案 + 换一批过滤逻辑）
  const _ = qRe(o).length > 0;
  const x = ZOn(e, _);
  const w = uFt(x, s ?? undefined);
  const C = _
    ? w.filter((S) => qW(qRe(o), S.display_name, S.description, S.source))
    : w;

  return (
    <Dialog title="Slash commands" onClose={n}>
      <$ae
        value={o}
        onChange={r}
        placeholder="Filter commands…"
        autoFocus={true}
      />
      {l && (
        <div className={_i.error} role="alert">
          {l}
        </div>
      )}
      {d && (
        <div className={_i.notice} role="status">
          {d}
        </div>
      )}
      <XOn
        commands={_ ? YOn(x, o) : x}
        emptyMessage={_ ? "No matching commands." : "No slash commands available."}
        onSelect={t}
        skillRows={s ?? undefined}
        extraSkillRows={C}
        skillBusy={h}
        onSetSkillState={i ? g : undefined}
      />
    </Dialog>
  );
}
