/**
 * SandboxDialog —— Sandbox 设置对话框（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号，JSX 1:1 全量翻译）：
 *   gNt @289085-289395  对话框本体：load() 拉取沙箱状态（形状校验失败 → 报错），
 *                       Mode 三选一（auto-allow/regular/disabled，oDn）、
 *                       "Allow unsandboxed fallback" 开关（Sh）、
 *                       Excluded commands 列表 + 添加表单（excludeCommand）、
 *                       Dependencies 错误/警告列表、Restrictions 分节
 *                       （Denied reads / Allowed within denied reads / Allowed writes /
 *                        Denied within allowed writes / Allowed domains (managed) /
 *                        Allowed domains / Denied domains / Allowed Unix sockets /
 *                        Patterns ignored on Linux）。
 *   oDn @288946         Mode 选项表（auto_allow_available/no_sandbox_allowed 门控）
 *   rDn @288970         平台/锁定/依赖错误 → lockReason 文案
 *   sDn @288983         “设置开启但未启动”提示文案
 *   mNt @288994         错误 → 文案（云会话特判 + Zu 转义）
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect  ut=useCallback
 *            At=useMemo  Dt=useSignals  me/na=Fragment  m/k=createElement
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   i/o       沙箱状态 SandboxStatus | null（useState null）
 *   r/s       加载/编辑失败文案（useState null）
 *   a/l       编辑结果提示（unconfirmed/pending → 文案）（useState null）
 *   c/d       编辑请求进行中（useState false）
 *   u/h       Excluded commands 输入框内容（useState ""）
 *   p         load 的 ref 镜像（渲染期同步 p.current = e）
 *   f         useCallback：加载（形状校验 + 竞态无关）
 *   g         async 编辑回调（onEdit，失败回滚到 f() 重拉）
 * 派生：y lockReason、b 未启动提示、_ 禁用态（y!==null || busy）、
 *       x 显示用 Mode（disabled 且 no_sandbox_allowed 不允许 → 显示 regular）、
 *       w overrides 是否锁定、S 非空 restrictions 分节。
 *
 * 依赖：tr → placeholders.Dialog；Rb → placeholders.CheckIcon（占位，
 *       @255198 heroicons “Check”）；Sh @274554 —— 开关（pc 占位）；
 *       样式：au（7kXHPg，12 类）@288943 已收录于 styles.ts 的 styles7kXHPg；
 *       _i（XfsNxw，20 类）@285304 已收录于 styles.ts 的 sandboxDialog；
 *       Ee（IHCQeQ）@278580 styles.ts 未收录 —— 本文件本地内联用到的子集。
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Dialog, CheckIcon as Rb, useSignals as Dt } from "./placeholders";
import { styles7kXHPg as au, sandboxDialog as _i, styles0c4GDA as Zw } from "../styles";

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联：Ee（IHCQeQ @278580，styles.ts 未收录）本文件用到的子集
 * ════════════════════════════════════════════════════════════════════ */
const Ee = {
  formField: "formField_IHCQeQ",
  formLabel: "formLabel_IHCQeQ",
  formInput: "formInput_IHCQeQ",
  actionButton: "actionButton_IHCQeQ",
  optionGroup: "optionGroup_IHCQeQ",
  scopeOption: "scopeOption_IHCQeQ",
  scopeOptionSelected: "scopeOptionSelected_IHCQeQ",
  scopeOptionText: "scopeOptionText_IHCQeQ",
  scopeOptionLabel: "scopeOptionLabel_IHCQeQ",
  scopeOptionDescription: "scopeOptionDescription_IHCQeQ",
};

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** 沙箱 restriction 列表（S 分节的八类） */
export interface SandboxRestrictions {
  fs_deny_read: string[];
  fs_allow_read: string[];
  fs_allow_write: string[];
  fs_deny_write: string[];
  network_managed: boolean;
  network_allowed_domains: string[];
  network_denied_domains: string[];
  unix_sockets: string[];
  ignored_glob_patterns: string[];
  [k: string]: unknown;
}

/** load() 返回的沙箱状态 */
export interface SandboxStatus {
  supported: boolean;
  unsupported_reason?: string; // "wsl1" | "excluded_platform" | 其他
  enabled: boolean;
  enabled_in_settings: boolean;
  unavailable_reason?: string;
  locked?: boolean;
  overrides_locked?: boolean;
  unsandboxed_fallback: boolean;
  no_sandbox_allowed?: boolean;
  auto_allow_available?: boolean;
  mode: string; // "auto-allow" | "regular" | "disabled"
  excluded_commands: string[];
  dependencies: { errors: string[]; warnings: string[] };
  restrictions: SandboxRestrictions;
  [k: string]: unknown;
}

/** onEdit 的编辑载荷（mode / fallback 开关 / 排除命令 三类） */
export type SandboxEdit =
  | { mode: string }
  | { allowUnsandboxedCommands: boolean }
  | { excludeCommand: string };

/** onEdit 回复 */
export interface SandboxEditReply {
  dialog: SandboxStatus;
  unconfirmed?: "output" | "timeout" | "unexpected";
  pending?: boolean;
  [k: string]: unknown;
}

export interface SandboxDialogProps {
  /** 拉取沙箱状态；形状不符/失败都会进入错误文案 */
  load: () => Promise<SandboxStatus>;
  /** 应用一项编辑；返回编辑后的最新状态 */
  onEdit: (edit: SandboxEdit) => Promise<SandboxEditReply>;
  onClose: () => void;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/* ════════════════════════════════════════════════════════════════════
 * 模块级辅助（原符号与行号，逻辑 1:1）
 * ════════════════════════════════════════════════════════════════════ */

// 占位子组件：Sh @274554 —— 开关（track/thumb，props: { isOn, label, isLocked, tone }）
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

// Zu @178397 —— 不可见字符转义为可见符号（控制字符 → ␛/␡/\\u{...}，保留 emoji）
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

// oDn @288946 —— Mode 选项表（按 auto_allow_available / no_sandbox_allowed 门控）
function oDn(
  e: SandboxStatus,
): Array<{ value: string; label: string; description: string }> {
  return [
    ...(e.auto_allow_available
      ? [
          {
            value: "auto-allow",
            label: "Sandbox commands, with auto-allow",
            description:
              "Sandboxed commands run without a permission prompt; your ask and deny rules still apply",
          },
        ]
      : []),
    {
      value: "regular",
      label: e.auto_allow_available
        ? "Sandbox commands, with regular permissions"
        : "Sandbox commands",
      description:
        "Commands run inside the sandbox; the usual permission prompts apply",
    },
    ...(e.no_sandbox_allowed
      ? [
          {
            value: "disabled",
            label: "No sandbox",
            description: "Commands run outside the sandbox",
          },
        ]
      : []),
  ];
}

// rDn @288970 —— 平台/锁定/依赖错误 → lockReason（null = 无锁定原因）
function rDn(e: SandboxStatus): string | null {
  if (!e.supported)
    switch (e.unsupported_reason) {
      case "wsl1":
        return "Sandboxing needs WSL2; it is not available on WSL1.";
      case "excluded_platform":
        return "Sandboxing is turned off for this platform by your organization's settings.";
      default:
        return "Sandboxing is not available on this platform.";
    }
  if (e.locked)
    return "These settings are set by a higher-priority configuration and cannot be changed here.";
  if (e.dependencies.errors.length > 0)
    return "The sandbox cannot run until the missing dependencies below are installed.";
  return null;
}

// sDn @288983 —— “设置开启但未在本会话启动”提示（null = 无提示）
function sDn(e: SandboxStatus): string | null {
  if (
    !e.supported ||
    !e.enabled_in_settings ||
    e.enabled ||
    e.dependencies.errors.length > 0
  )
    return null;
  return e.unavailable_reason
    ? `The sandbox is on in the settings but cannot run: ${e.unavailable_reason}`
    : "The sandbox is on in the settings but did not start in this session; start a new session to try again.";
}

// mNt @288994 —— 错误 → 文案（云托管会话特判，其余 Zu 转义）
function mNt(e: unknown): string {
  const t = e instanceof Error ? e.message : String(e);
  return t.includes("not available in a cloud-hosted session")
    ? "The sandbox settings can't be shown or changed here while this session runs in the cloud."
    : Zu(t);
}

/* ════════════════════════════════════════════════════════════════════
 * gNt → SandboxDialog @289085 —— 对话框本体
 * ════════════════════════════════════════════════════════════════════ */
export function SandboxDialog(props: unknown) {
  const { load: e, onEdit: t, onClose: n } = props as SandboxDialogProps;
  Dt(); // signals 订阅（原 gNt 体内首行）
  const [i, o] = useState<SandboxStatus | null>(null); // 沙箱状态
  const [r, s] = useState<string | null>(null); // 失败文案
  const [a, l] = useState<string | null>(null); // 编辑结果提示
  const [c, d] = useState(false); // 编辑请求进行中
  const [u, h] = useState(""); // Excluded commands 输入框
  const p = useRef<() => Promise<SandboxStatus>>(e); // load 的 ref 镜像
  p.current = e;

  // f —— 加载状态（回复形状校验，不符 → 报错文案）
  const f = useCallback(async () => {
    try {
      const E = await p.current();
      if (
        typeof E.supported !== "boolean" ||
        !E.dependencies ||
        !Array.isArray(E.dependencies.errors) ||
        !Array.isArray(E.excluded_commands) ||
        !E.restrictions
      )
        throw Error("The sandbox dialog reply was not in the expected shape");
      o(E);
    } catch (E) {
      s(mNt(E));
    }
  }, []);

  // 挂载时加载一次
  useEffect(() => {
    f();
  }, [f]);

  // g —— 应用一项编辑；unconfirmed/pending → 提示文案；失败回滚重拉
  async function g(E: SandboxEdit) {
    s(null);
    l(null);
    d(true);
    try {
      const I = await t(E);
      o(I.dialog);
      l(
        I.unconfirmed
          ? `${gp(I.unconfirmed, "the change")}, and this session still shows the previous value. Try again, or reopen this dialog to check.`
          : I.pending
            ? "Saved, but this session still shows the previous value. A higher-priority setting may be overriding it, or the session hasn't picked the change up yet."
            : null,
      );
    } catch (I) {
      s(mNt(I));
      await f();
    } finally {
      d(false);
    }
  }

  // 派生：锁定原因 / 未启动提示
  const y = i ? rDn(i) : null;
  const b = i ? sDn(i) : null;
  const _ = y !== null || c; // 禁用态
  // 显示用 Mode：组织不允许关沙箱时，disabled 显示为 regular
  const x =
    i && !i.no_sandbox_allowed && i.mode === "disabled" ? "regular" : i?.mode;
  // overrides 是否锁定（开关/排除命令输入禁用）
  const w = !i || !i.supported || !i.enabled_in_settings || i.overrides_locked;
  // 非空 restrictions 分节（标签, 值列表）
  const S = (
    i
      ? ([
          ["Denied reads", i.restrictions.fs_deny_read],
          ["Allowed within denied reads", i.restrictions.fs_allow_read],
          ["Allowed writes", i.restrictions.fs_allow_write],
          ["Denied within allowed writes", i.restrictions.fs_deny_write],
          [
            i.restrictions.network_managed
              ? "Allowed domains (managed)"
              : "Allowed domains",
            i.restrictions.network_allowed_domains,
          ],
          ["Denied domains", i.restrictions.network_denied_domains],
          ["Allowed Unix sockets", i.restrictions.unix_sockets],
          ["Patterns ignored on Linux", i.restrictions.ignored_glob_patterns],
        ] as Array<[string, string[]]>)
      : []
  ).filter(([, E]) => E.length > 0);

  return (
    <Dialog
      title="Sandbox"
      onClose={n}
      showCloseButton={true}
      closeOnClickOutside={!c}
      maxWidth={520}
      scrollInside={true}
    >
      {/* 加载/编辑失败 */}
      {r && (
        <div className={_i.error} role="alert">
          {r}
        </div>
      )}
      {/* 编辑结果提示 */}
      {a && (
        <div className={_i.notice} role="status">
          {a}
        </div>
      )}
      {/* 首次加载中 */}
      {!i && !r && <p className={_i.loading}>Loading…</p>}
      {i && (
        <>
          {/* 锁定原因 */}
          {y && (
            <p className={au.lockReason} role="status">
              {y}
            </p>
          )}
          {/* 设置开启但未启动 */}
          {b && (
            <p className={au.lockReason} role="status">
              {Zu(b)}
            </p>
          )}
          {/* Mode 三选一 */}
          {i.supported && (
            <div className={Ee.formField}>
              <span className={Ee.formLabel}>Mode</span>
              <div
                className={Ee.optionGroup}
                role="group"
                aria-label="Mode"
              >
                {oDn(i).map((E) => (
                  <button
                    key={E.value}
                    type="button"
                    data-option={E.value}
                    className={`${Ee.scopeOption} ${au.modeOption} ${x === E.value ? Ee.scopeOptionSelected : ""}`}
                    aria-pressed={x === E.value}
                    disabled={_}
                    onClick={() => {
                      if (i.mode !== E.value) g({ mode: E.value });
                    }}
                  >
                    <div className={Ee.scopeOptionText}>
                      <span className={Ee.scopeOptionLabel}>{E.label}</span>
                      <span className={Ee.scopeOptionDescription}>
                        {E.description}
                      </span>
                    </div>
                    <span className={au.current} aria-hidden="true">
                      {x === E.value && <Rb />}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Allow unsandboxed fallback 开关 */}
          {i.supported && (
            <div className={Ee.formField}>
              <span className={Ee.formLabel}>Overrides</span>
              <div className={_i.toggles}>
                <div
                  className={`${_i.toggleRow} ${w || c ? _i.inert : ""}`}
                  role="switch"
                  aria-checked={i.unsandboxed_fallback}
                  aria-disabled={w || c}
                  tabIndex={w || c ? -1 : 0}
                  onClick={() => {
                    if (!w && !c)
                      g({
                        allowUnsandboxedCommands: !i.unsandboxed_fallback,
                      });
                  }}
                  onKeyDown={(E) => {
                    if ((E.key === "Enter" || E.key === " ") && !w && !c) {
                      E.preventDefault();
                      g({
                        allowUnsandboxedCommands: !i.unsandboxed_fallback,
                      });
                    }
                  }}
                >
                  <span className={_i.toggleLabel}>
                    Allow unsandboxed fallback
                  </span>
                  <Sh isOn={i.unsandboxed_fallback} isLocked={w} />
                </div>
              </div>
              <p className={au.help}>
                {i.unsandboxed_fallback
                  ? "When a command fails because of a sandbox restriction, Claude may retry it outside the sandbox, with the usual permission prompts."
                  : "Every command Claude runs must run in the sandbox, unless its pattern is excluded below."}
                {!i.enabled_in_settings &&
                  " Turn the sandbox on to change this."}
                {i.enabled_in_settings &&
                  i.overrides_locked &&
                  " Set by a higher-priority configuration."}
              </p>
            </div>
          )}
          {/* Excluded commands */}
          {i.supported && (
            <div className={Ee.formField}>
              <span className={Ee.formLabel}>Excluded commands</span>
              <p className={au.help}>
                Commands matching these patterns run outside the sandbox.
              </p>
              {i.excluded_commands.length > 0 ? (
                <ul className={au.list}>
                  {i.excluded_commands.map((E, I) => (
                    <li key={`${I}-${E}`} className={au.listItem}>
                      {Ip(E)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={au.help}>None</p>
              )}
              <form
                className={au.addRow}
                onSubmit={(E) => {
                  E.preventDefault();
                  const I = u.trim();
                  if (I !== "" && !i.locked && !c) {
                    h("");
                    g({ excludeCommand: I });
                  }
                }}
              >
                <input
                  type="text"
                  className={Ee.formInput}
                  placeholder="Command pattern, for example npm run test:*"
                  aria-label="Command pattern to exclude"
                  value={u}
                  disabled={i.locked || c}
                  onChange={(E) => h(E.target.value)}
                />
                <button
                  type="submit"
                  className={Ee.actionButton}
                  disabled={i.locked || c || u.trim() === ""}
                >
                  Exclude
                </button>
              </form>
            </div>
          )}
          {/* Dependencies 错误/警告 */}
          {(i.dependencies.errors.length > 0 ||
            i.dependencies.warnings.length > 0) && (
            <div className={Ee.formField}>
              <span className={Ee.formLabel}>Dependencies</span>
              <ul className={au.list}>
                {i.dependencies.errors.map((E, I) => (
                  <li key={`${I}-${E}`} className={`${au.listItem} ${au.missing}`}>
                    {Ip(E)}
                  </li>
                ))}
                {i.dependencies.warnings.map((E, I) => (
                  <li key={`${I}-${E}`} className={au.listItem}>
                    {Ip(E)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* 托管域名空提示 */}
          {i.restrictions.network_managed &&
            i.restrictions.network_allowed_domains.length === 0 && (
              <p className={au.help}>
                The allowed domains are set by a higher-priority configuration.
              </p>
            )}
          {/* Restrictions 分节 */}
          {S.length > 0 && (
            <div className={Ee.formField}>
              <span className={Ee.formLabel}>Restrictions</span>
              {S.map(([E, I]) => (
                <div key={E} className={au.restriction}>
                  <span className={au.restrictionLabel}>{E}</span>
                  <span className={au.restrictionValues}>
                    {Ip(I.join(", "))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}

// gp @282985 —— unconfirmed 原因 → 文案（与 ChromeDialog/HooksDialog 等一致，局部 1:1）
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
