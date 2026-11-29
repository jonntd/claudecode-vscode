/**
 * PermissionRulesPanel —— 权限规则面板对话框（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号，JSX 1:1 全量翻译）：
 *   fNt @288536-288718  面板本体：加载 listPermissionRules → allow/ask/deny 三组
 *                       规则列表（QAn）+ workspace 目录清单（JAn）+ 移除确认
 *                       浮层（eDn）+ 添加规则浮层（nDn）；远程会话只读提示。
 *   YAn @288719         规则清单（错误/企业托管提示/警告/空态/三组行为分节）
 *   XAn @288832         行来源文案（From … / not in effect / this session only）
 *   QAn @288843         单个 behavior 分节：标题 + 计数 + Add rule… + 行条目
 *   JAn @288908         Workspace (N) 分节：原始 cwd + 追加目录
 *   eDn @288929         移除确认浮层（Remove <behavior> rule?）
 *   nDn @288972         添加规则浮层（输入框 + Save for 目的地 select）
 *   pNt @288505         规则描述 span（prefix + emphasis<strong> + suffix）
 * 辅助：OV/vWt @177880（目的地可写判断）、qAn/o0/xTe @288462（显示转义）、
 *       KAn/JW @288480（来源文案表）、yTe/hNt @288499、GAn @288502（按行为分组）、
 *       wTe @288521、ZAn @288523（只读原因）、Lt/Ay/KWt @178733（bidi 转义）、
 *       gp @282985（unconfirmed 原因文案）。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect  ut=useCallback
 *            At=useMemo  Dt=useSignals  me/na=Fragment  m/k=createElement
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   n/i       规则状态 PermissionRulesState | null（useState null）
 *   o/r       列表加载失败文案（useState null）
 *   s/a       待确认移除的规则条目（useState null）
 *   l/c       待添加规则的 behavior（useState null）
 *   d/u       添加时的 warnings（useState []）
 *   h/p       挂起提示（unconfirmed/pending → 文案）（useState null）
 *   f/g       移除/添加请求进行中（useState false）
 *   y/b       移除/添加失败文案（useState null）
 *   _         session.isRemote.value（远程会话只读）
 *   x ref     卸载守卫
 *   w         静默刷新（错误路径里重拉一次列表）
 *   C         移除确认回调（removePermissionRule）
 *   S         添加提交回调（addPermissionRules）
 *   E         本地可编辑 = 已加载 && !managedOnly && !远程
 * 回调/子组件互调：YAn→QAn(onRemove/onAdd)→fNt(C/S)；nDn 内部 r/s 输入值、
 *   a/l 目的地（Xae() localStorage 初值 + OV 校验 + Qae 持久化）。
 *
 * 依赖：tr → placeholders.Dialog；ol → SmallComponents.Button；
 *       XW/Yae/Xae/Qae → PermissionCardParts（已还原）；
 *       样式模块 Do（0Reg3g 哈希，26 类）@288437 —— 已收录于 styles.ts 的
 *       permissionRules，本文件以 Do 别名导入，键名 + 哈希值 1:1。
 */

import { useEffect, useRef, useState } from "react";
import { Dialog, useSignals as Dt } from "./placeholders";
import { Button } from "./SmallComponents"; // 原 ol @272913 —— 通用按钮
import { XW, Yae, Xae, Qae } from "./PermissionCardParts"; // @287496-287521 目的地表与 localStorage 持久化
import { permissionRules as Do } from "../styles"; // @288437 —— 本面板样式模块（原符号 Do）

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** 规则 behavior（yTe @288499 顺序即展示顺序） */
export type PermissionRuleBehavior = "allow" | "ask" | "deny";

/** 规则来源（KAn @288480 文案表的键全集） */
export type PermissionRuleSource =
  | "userSettings"
  | "projectSettings"
  | "localSettings"
  | "flagSettings"
  | "policySettings"
  | "cliArg"
  | "command"
  | "session"
  | "mcpMount"
  | "toolsNarrowing"
  | "mcpServerPolicy"
  | "hostCredential";

/** 规则描述富文本（pNt 渲染 prefix + emphasis<strong> + suffix） */
export interface PermissionRuleDescription {
  prefix: string;
  emphasis?: string;
  suffix?: string;
  [k: string]: unknown;
}

/** 单条权限规则行 */
export interface PermissionRule {
  rule: string;
  behavior: PermissionRuleBehavior;
  source: PermissionRuleSource;
  description?: PermissionRuleDescription;
  /** 企业托管白名单模式下不生效 */
  notInEffect?: boolean;
  /** persistent = 可从设置文件增删；其余为只读 */
  editability?: string;
  [k: string]: unknown;
}

/** 追加的 workspace 目录 */
export interface PermissionWorkspaceDirectory {
  path: string;
  source: PermissionRuleSource;
  [k: string]: unknown;
}

/** 设置文件加载失败明细（YAn 错误块） */
export interface PermissionRulesStateError {
  file?: string;
  message: string;
  [k: string]: unknown;
}

/** listPermissionRules().state 的规则状态 */
export interface PermissionRulesState {
  rules: PermissionRule[];
  workspaceDirectories: PermissionWorkspaceDirectory[];
  originalCwd: string;
  /** 企业托管：仅托管规则生效 */
  managedOnly?: boolean;
  errors?: PermissionRulesStateError[];
  [k: string]: unknown;
}

/** 移除/添加回复的公共形状 */
export interface PermissionRuleMutationReply {
  state?: PermissionRulesState;
  error?: string;
  unconfirmed?: "output" | "timeout" | "unexpected";
  pending?: boolean;
  warnings?: string[];
  [k: string]: unknown;
}

export interface PermissionRulesSessionLike {
  isRemote: { value: boolean };
  listPermissionRules: () => Promise<PermissionRuleMutationReply>;
  removePermissionRule: (
    rule: string,
    behavior: PermissionRuleBehavior,
    source: PermissionRuleSource,
  ) => Promise<PermissionRuleMutationReply>;
  addPermissionRules: (
    rules: string[],
    behavior: PermissionRuleBehavior,
    source: PermissionRuleSource,
  ) => Promise<PermissionRuleMutationReply>;
  // TODO: 其余 session 能力待按调用方补充
  [k: string]: unknown;
}

export interface PermissionRulesPanelProps {
  session: PermissionRulesSessionLike;
  onClose: () => void;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/* ════════════════════════════════════════════════════════════════════
 * 模块级辅助（原符号与行号，逻辑 1:1）
 * ════════════════════════════════════════════════════════════════════ */

// KWt @178733 —— bidi 控制字符（Lt 的转义目标）
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

// Ay @178746 —— 递归字符串变换（字符串直接替换；数组逐项；对象按 n 决定是否连键名一起替换）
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

// qAn @288462 —— 需转义的空白/控制字符类（cv = 控制类 + Default_Ignorable + 盲文空白）
const cv =
  "\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Cn}\\u2028\\u2029\\p{Default_Ignorable_Code_Point}\\u2800"; // 原 cv @187098
const qAn = new RegExp(
  `[${cv}\\u00A0\\u1680\\u2000-\\u200A\\u202F\\u205F\\u3000]`,
  "gu",
);

// o0 @288465 —— 显示用转义 + 首尾空格转 \u0020
export function o0(e: string): string {
  return xTe(e).replace(/^ +| +$/g, (t) => "\\u0020".repeat(t.length));
}

// xTe @288467 —— bidi 转义 + 其余控制/空白字符 → \uXXXX / \u{XXXXX}
export function xTe(e: string): string {
  return Lt(e.replace(/\\(?=u(?:[0-9a-fA-F]{4}|\{[0-9a-fA-F]+\}))/g, "\\u005C")).replace(
    qAn,
    (t) => {
      const n = t.codePointAt(0) ?? 0;
      const i = n.toString(16).toUpperCase();
      return n > 65535 ? `\\u{${i}}` : `\\u${i.padStart(4, "0")}`;
    },
  );
}

// KAn @288480 —— 规则来源 → 展示文案
const KAn: Record<PermissionRuleSource, string> = {
  userSettings: "user settings",
  projectSettings: "shared project settings",
  localSettings: "project local settings",
  flagSettings: "settings given at startup",
  policySettings: "enterprise managed settings",
  cliArg: "startup options",
  command: "a command's configuration",
  session: "current session",
  mcpMount: "Remote Control server mount",
  toolsNarrowing: "a limited tool set",
  mcpServerPolicy: "MCP server policy",
  hostCredential: "cloud-session credential guard",
};

// JW @288493 —— 来源文案（未知来源原样返回）
export function JW(e: PermissionRuleSource | string): string {
  return KAn[e as PermissionRuleSource] ?? e;
}

// vWt @177880 + OV @177881 —— 可写入的设置目的地
const vWt: string[] = ["userSettings", "projectSettings", "localSettings"];
export function OV(e: string): boolean {
  return vWt.includes(e);
}

// gp @282985 —— unconfirmed 原因 → 文案（t 为动作名词短语）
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

// yTe @288499 + hNt —— 行为列表与标题
const yTe: PermissionRuleBehavior[] = ["allow", "ask", "deny"];
const hNt: Record<PermissionRuleBehavior, string> = {
  allow: "Allow",
  ask: "Ask",
  deny: "Deny",
};

// GAn @288502 —— 按行为分组（未知行为忽略）
function GAn(e: PermissionRulesState): Record<PermissionRuleBehavior, PermissionRule[]> {
  const t: Record<PermissionRuleBehavior, PermissionRule[]> = {
    allow: [],
    ask: [],
    deny: [],
  };
  for (const n of e.rules) t[n.behavior]?.push(n);
  return t;
}

// wTe @288521 —— 警告文案（即 o0）
function wTe(e: string): string {
  return o0(e);
}

// ZAn @288523 —— 行只读原因（可持久化/notInEffect 时无原因）
function ZAn(e: PermissionRule): string | null {
  if (e.notInEffect) return null;
  if (e.editability === "persistent") return null;
  switch (e.source) {
    case "cliArg":
      return "Not saved in a settings file.";
    case "session":
      return "Approved for this session only; not saved in a settings file.";
    case "policySettings":
      return "Managed by enterprise settings.";
    case "flagSettings":
      return "From a settings file given at startup.";
    case "command":
      return "Granted by a command; change it in the command.";
    default:
      return "Read-only.";
  }
}

// XAn @288832 —— 行来源文案
function XAn(e: PermissionRule): string {
  const t = `From ${o0(JW(e.source))}`;
  if (e.notInEffect) return `${t} (not in effect)`;
  if (e.source === "cliArg") return `${t} (this session only)`;
  return t;
}

/* ════════════════════════════════════════════════════════════════════
 * pNt → RuleDescriptionSpan @288505 —— 规则描述 span
 * ════════════════════════════════════════════════════════════════════ */
function pNt({ description: e }: { description: PermissionRuleDescription }) {
  return (
    <span className={Do.ruleDescription}>
      {xTe(e.prefix)}
      {e.emphasis !== undefined && <strong>{o0(e.emphasis)}</strong>}
      {e.suffix !== undefined && xTe(e.suffix)}
    </span>
  );
}
// pNt 为小写原符号，JSX 中使用大写别名
const PNt = pNt;

/* ════════════════════════════════════════════════════════════════════
 * fNt → PermissionRulesPanel @288536 —— 面板本体
 * ════════════════════════════════════════════════════════════════════ */
export function PermissionRulesPanel(props: unknown) {
  const { session: e, onClose: t } = props as PermissionRulesPanelProps;
  Dt(); // signals 订阅（原 fNt 首行）
  const [n, i] = useState<PermissionRulesState | null>(null); // 规则状态
  const [o, r] = useState<string | null>(null); // 列表加载失败文案
  const [s, a] = useState<PermissionRule | null>(null); // 待确认移除的条目
  const [l, c] = useState<PermissionRuleBehavior | null>(null); // 待添加的 behavior
  const [d, u] = useState<string[]>([]); // 添加产生的 warnings
  const [h, p] = useState<string | null>(null); // 挂起提示（unconfirmed/pending）
  const [f, g] = useState(false); // 移除/添加进行中
  const [y, b] = useState<string | null>(null); // 移除/添加失败文案
  const _ = e.isRemote.value; // 远程会话只读
  const x = useRef(false); // 卸载守卫

  // 卸载守卫：挂载时复位，卸载后置真
  useEffect(
    () => (
      (x.current = false),
      () => {
        x.current = true;
      }
    ),
    [],
  );

  // 挂载/会话切换时拉取规则列表（竞态守卫）
  useEffect(() => {
    let I = false;
    return (
      e
        .listPermissionRules()
        .then((L) => {
          if (I) return;
          if (L.state) i(L.state);
          else r(L.error ?? "unknown error");
        })
        .catch((L: unknown) => {
          if (!I) r(L instanceof Error ? L.message : String(L));
        }),
      () => {
        I = true;
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e]);

  // w —— 静默刷新（错误路径里重拉一次，成功则更新状态）
  const w = () => {
    e.listPermissionRules()
      .then((I) => {
        if (!x.current && I.state) i(I.state);
      })
      .catch(() => {});
  };

  // C —— 移除确认：removePermissionRule，成功更新状态 + unconfirmed/pending 提示
  const C = (I: PermissionRule) => {
    if (f || !OV(I.source)) return;
    g(true);
    b(null);
    e.removePermissionRule(I.rule, I.behavior, I.source)
      .then((L) => {
        if (x.current) return;
        g(false);
        if (L.state) {
          i(L.state);
          a(null);
          u([]);
          p(
            L.unconfirmed
              ? `${gp(L.unconfirmed, "the removal")}. If the rule is still shown after you reopen this dialog, try again.`
              : L.pending
                ? `Removed from ${JW(I.source)}. If the rule is still shown, Claude Code is still re-reading its settings; reopen this dialog to check.`
                : null,
          );
        } else {
          b(L.error ?? "unknown error");
          w();
        }
      })
      .catch((L: unknown) => {
        if (x.current) return;
        g(false);
        b(L instanceof Error ? L.message : String(L));
        w();
      });
  };

  // S —— 添加提交：addPermissionRules，成功清空目的地选择 + warnings/提示
  const S = (I: string, L: PermissionRuleBehavior, R: PermissionRuleSource) => {
    if (f) return;
    g(true);
    b(null);
    e.addPermissionRules([I], L, R)
      .then((D) => {
        if (x.current) return;
        g(false);
        if (D.state) {
          i(D.state);
          u(D.warnings ?? []);
          p(
            D.unconfirmed
              ? `${gp(D.unconfirmed, "the save")}. If the rule is not shown after you reopen this dialog, try again.`
              : D.pending
                ? `Saved to ${JW(R)}. Not listed yet: this session is still re-reading its settings (reopen this dialog to check)${L === "allow" ? ", or it ignores this rule (in auto permission mode, allow rules for risky commands are not applied)." : "."}`
                : null,
          );
          c(null);
        } else {
          b(D.error ?? "unknown error");
          w();
        }
      })
      .catch((D: unknown) => {
        if (x.current) return;
        g(false);
        b(D instanceof Error ? D.message : String(D));
        w();
      });
  };

  // E —— 本地可编辑（非托管-only 且非远程会话）
  const E = n !== null && !n.managedOnly && !_;

  return (
    <Dialog title="Permission rules" onClose={t}>
      {/* 加载中 */}
      {!n && !o && <div className={Do.loadingText}>Loading permission rules…</div>}
      {/* 列表加载失败 */}
      {o && (
        <div className={Do.errorMessage}>
          {"Couldn’t load permission rules from this session:"}{" "}
          {o0(o)}
        </div>
      )}
      {/* 远程会话只读提示 */}
      {n && _ && (
        <div className={Do.managedNotice}>
          This session runs on another machine, so its permission rules can be
          viewed here but not changed.
        </div>
      )}
      {/* 移除确认浮层 */}
      {n && s && (
        <EDn
          entry={s}
          busy={f}
          error={y}
          onConfirm={() => C(s)}
          onCancel={() => {
            a(null);
            b(null);
          }}
        />
      )}
      {/* 添加规则浮层 */}
      {n && !s && l && (
        <NDn
          behavior={l}
          busy={f}
          error={y}
          onSubmit={(I: string, L: PermissionRuleSource) => S(I, l, L)}
          onCancel={() => {
            c(null);
            b(null);
          }}
        />
      )}
      {/* 规则清单 */}
      {n && !s && !l && (
        <YAn
          state={n}
          canEdit={E}
          addNotes={d}
          pendingNotice={h}
          onRemove={(I: PermissionRule) => {
            b(null);
            p(null);
            a(I);
          }}
          onAdd={(I: PermissionRuleBehavior) => {
            b(null);
            u([]);
            p(null);
            c(I);
          }}
        />
      )}
      {/* 底部范围说明 */}
      <p className={Do.scopeNote}>
        Rules and workspace directories come from the running session, including
        approvals made for this session only and rules set when the session
        started.{" "}
        {E &&
          "Rules you add or remove here are written to the settings file you choose. "}
        Workspace directories are listed here for reference.
      </p>
    </Dialog>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * YAn → RulesList @288719 —— 规则清单（错误/托管提示/警告/空态/分节/Workspace）
 * ════════════════════════════════════════════════════════════════════ */
function YAn({
  state: e,
  canEdit: t,
  addNotes: n,
  pendingNotice: i,
  onRemove: o,
  onAdd: r,
}: {
  state: PermissionRulesState;
  canEdit: boolean;
  addNotes: string[];
  pendingNotice: string | null;
  onRemove: (row: PermissionRule) => void;
  onAdd: (behavior: PermissionRuleBehavior) => void;
}) {
  const s = GAn(e);
  // 全空（三组规则均为空且无追加 workspace 目录）
  const a =
    yTe.every((c) => s[c].length === 0) && e.workspaceDirectories.length === 0;
  // 存在不生效的行（企业托管白名单）
  const l = yTe.some((c) => s[c].some((d) => d.notInEffect));
  return (
    <>
      {/* 设置文件加载失败明细 */}
      {(e.errors ?? []).length > 0 && (
        <div className={Do.errorMessage}>
          {(e.errors ?? []).map((c, d) => (
            <div key={d}>
              {"Settings file failed to load:"}{" "}
              {o0(c.file ?? "unknown")} — {o0(c.message)}. Its settings,
              including permission rules, are not in effect.
            </div>
          ))}
        </div>
      )}
      {/* 企业托管提示 */}
      {l && (
        <div className={Do.managedNotice}>
          Enterprise managed settings allow only managed permission rules. Rules
          from other settings files are shown below but are not in effect.
        </div>
      )}
      {/* 添加警告 / 挂起提示 */}
      {(n.length > 0 || i !== null) && (
        <div className={Do.warningMessage}>
          {n.map((c, d) => (
            <div key={`note-${d}`}>{wTe(c)}</div>
          ))}
          {i !== null && <div>{i}</div>}
        </div>
      )}
      {/* 空态 */}
      {a && (
        <div className={Do.emptyState}>
          <p>No permission rules are saved.</p>
          {!e.managedOnly && (
            <p className={Do.hint}>
              Choosing an “Always” option on a permission prompt saves a rule
              here
              {t ? ", or add one below" : ""}.
            </p>
          )}
        </div>
      )}
      {/* allow/ask/deny 三组分节（key 为 behavior） */}
      {yTe.map((c) => (
        <QAn
          key={c}
          behavior={c}
          rows={s[c]}
          canEdit={t}
          onRemove={o}
          onAdd={r}
        />
      ))}
      {/* Workspace 目录清单 */}
      <JAn state={e} />
    </>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * QAn → BehaviorSection @288843 —— 单个 behavior 分节
 * ════════════════════════════════════════════════════════════════════ */
function QAn({
  behavior: e,
  rows: t,
  canEdit: n,
  onRemove: i,
  onAdd: o,
}: {
  behavior: PermissionRuleBehavior;
  rows: PermissionRule[];
  canEdit: boolean;
  onRemove: (row: PermissionRule) => void;
  onAdd: (behavior: PermissionRuleBehavior) => void;
}) {
  // 无规则且不可编辑时不渲染该分节
  if (t.length === 0 && !n) return null;
  return (
    <div>
      <div className={Do.sectionHeading}>
        <span>
          {hNt[e]} ({t.length})
        </span>
        {n && (
          <button
            type="button"
            className={Do.addRuleButton}
            onClick={() => o(e)}
          >
            Add rule…
          </button>
        )}
      </div>
      {t.map((r, s) => {
        // 只读原因（仅可编辑时计算）
        const a = n ? ZAn(r) : null;
        // 可移除：可编辑 + 生效中 + 持久化来源
        const l = n && !r.notInEffect && r.editability === "persistent";
        return (
          <div
            key={s}
            className={`${Do.ruleItem} ${r.notInEffect ? Do.notInEffect : ""}`}
          >
            <span className={Do.ruleMain}>
              <span className={Do.ruleText}>{o0(r.rule)}</span>
              {r.description && <PNt description={r.description} />}
              {a !== null && (
                <span className={Do.readOnlyReason}>{a}</span>
              )}
            </span>
            <span className={Do.ruleActions}>
              <span className={Do.ruleSource}>{XAn(r)}</span>
              {l && (
                <button
                  type="button"
                  className={Do.removeButton}
                  onClick={() => i(r)}
                >
                  Remove
                </button>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * JAn → WorkspaceSection @288908 —— Workspace (N) 分节
 * ════════════════════════════════════════════════════════════════════ */
function JAn({ state: e }: { state: PermissionRulesState }) {
  return (
    <div>
      <div className={Do.sectionHeading}>
        {/* 计数 = 追加目录数 + 原始 cwd 这一行 */}
        <span>Workspace ({e.workspaceDirectories.length + 1})</span>
      </div>
      <div className={Do.ruleItem}>
        <span className={Do.ruleText}>{o0(e.originalCwd)}</span>
        <span className={Do.ruleSource}>Original working directory</span>
      </div>
      {e.workspaceDirectories.map((t, n) => (
        <div key={n} className={Do.ruleItem}>
          <span className={Do.ruleText}>{o0(t.path)}</span>
          <span className={Do.ruleSource}>
            From {o0(JW(t.source))}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * eDn → RemoveConfirmPanel @288929 —— 移除确认浮层
 * ════════════════════════════════════════════════════════════════════ */
function eDn({
  entry: e,
  busy: t,
  error: n,
  onConfirm: i,
  onCancel: o,
}: {
  entry: PermissionRule;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className={Do.overlayPanel}>
      <div className={Do.overlayTitle}>
        Remove {e.behavior} rule?
      </div>
      <div className={Do.confirmRule}>
        <span className={Do.ruleText}>{o0(e.rule)}</span>
        {e.description && <PNt description={e.description} />}
        <span className={Do.ruleSource}>
          From {o0(JW(e.source))}
        </span>
      </div>
      <p className={Do.overlayNote}>
        The rule is deleted from its settings file and stops applying to this
        session once Claude Code has re-read its settings.
      </p>
      {n && (
        <div className={Do.errorMessage}>
          Couldn’t remove the rule: {wTe(n)}
        </div>
      )}
      <div className={Do.overlayButtons}>
        <Button variant="primary" onClick={t ? undefined : i}>
          {t ? "Removing…" : "Remove rule"}
        </Button>
        <Button onClick={t ? undefined : o}>Cancel</Button>
      </div>
    </div>
  );
}
// eDn 为小写原符号，JSX 中使用大写别名
const EDn = eDn;

// tDn @288968 —— 添加浮层的目的地选项顺序
const tDn: PermissionRuleSource[] = [
  "localSettings",
  "userSettings",
  "projectSettings",
];

/* ════════════════════════════════════════════════════════════════════
 * nDn → AddRulePanel @288972 —— 添加规则浮层
 * ════════════════════════════════════════════════════════════════════ */
function nDn({
  behavior: e,
  busy: t,
  error: n,
  onSubmit: i,
  onCancel: o,
}: {
  behavior: PermissionRuleBehavior;
  busy: boolean;
  error: string | null;
  onSubmit: (rule: string, source: PermissionRuleSource) => void;
  onCancel: () => void;
}) {
  const [r, s] = useState(""); // 规则输入框
  // 目的地初值：localStorage 里的上次选择（需为可写目的地），否则 localSettings
  const [a, l] = useState<PermissionRuleSource>(() => {
    const d = Xae();
    return d !== null && OV(d) ? (d as PermissionRuleSource) : "localSettings";
  });
  const c = () => {
    const d = r.trim();
    if (d.length === 0 || t) return;
    // 记住本次选择并提交
    Qae(a);
    i(d, a);
  };
  return (
    <div className={Do.overlayPanel}>
      <div className={Do.overlayTitle}>
        Add {hNt[e].toLowerCase()} rule
      </div>
      <p className={Do.overlayNote}>
        A permission rule is a tool name, optionally followed by a specifier in
        parentheses, e.g. <code>WebFetch</code> or <code>Bash(ls *)</code>.
      </p>
      <input
        type="text"
        className={Do.ruleInput}
        value={r}
        placeholder="Enter permission rule…"
        onChange={(d) => s(d.target.value)}
        onKeyDown={(d) => {
          // 回车提交（忽略输入法组合中）
          if (d.key === "Enter" && !d.nativeEvent.isComposing) c();
        }}
        autoFocus={true}
      />
      <label className={Do.destinationRow}>
        <span>Save for</span>
        <select
          className={Do.destinationSelect}
          value={a}
          onChange={(d) => {
            // 仅接受可写目的地
            if (OV(d.target.value)) l(d.target.value as PermissionRuleSource);
          }}
        >
          {tDn.map((d) => (
            <option key={d} value={d} title={Yae[d]}>
              {XW[d]}
            </option>
          ))}
        </select>
      </label>
      {n && (
        <div className={Do.errorMessage}>
          Couldn’t add the rule: {wTe(n)}
        </div>
      )}
      <div className={Do.overlayButtons}>
        <Button variant="primary" onClick={t ? undefined : c}>
          {t ? "Adding…" : "Add rule"}
        </Button>
        <Button onClick={t ? undefined : o}>Cancel</Button>
      </div>
    </div>
  );
}

// 类型重导出
export type { PermissionRule as PermissionRulesPanelRule };
// nDn 为小写原符号，JSX 中使用大写别名
const NDn = nDn;
