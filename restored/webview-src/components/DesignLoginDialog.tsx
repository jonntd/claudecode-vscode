/**
 * DesignLoginDialog —— Claude Design 授权对话框（原版 webview 逆向还原）。
 *
 * 原始符号：uNt @ index.pretty.js 行 288178-288343（165 行，JSX 1:1 全量翻译）。
 * 子组件：$An（行内授权码表单，@288347-288417）一并完整还原；
 *         dNt（不可用原因，@288171）、_Te（错误文本，@288419）随文件内联。
 * 功能：load() 查询授权状态 → “Sign in with your claude.ai account”发起
 *       浏览器授权（onSignIn 带进度回调上报 url/manualUrl/manualFirst），
 *       展示粘贴授权码表单（Enter 提交 / Submit 按钮）→ onSubmitCode；
 *       授权成功显示 notice；卸载时若仍在授权流程中调用 onCancel。
 *
 * CSS 模块：su（S-aIPA 哈希，12 类）@ index.pretty.js 行 288156 ——
 *           styles.ts 未收录，本地内联；另复用 Ee（IHCQeQ）模块的
 *           formInput / actionButton 两键（@278580，McpDialog.tsx 同款内联）
 *           与 _i（XfsNxw）模块的 error / notice 两键（@285304）。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect
 *            m/k=createElement  me=Fragment
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   a/l       授权状态 DesignStatus|null（useState null）
 *   c/d       错误文案（string|null）
 *   u/h       浏览器授权进行中（boolean）
 *   p/f       授权页地址 {url, manualUrl, manualFirst}|null（onSignIn 进度上报）
 *   g/y       授权码输入框内容（string）
 *   b/_       授权码提交中（boolean）
 *   x/w       成功提示（string|null）
 *   C         load 的 ref 镜像；S  onSignIn 的 ref 镜像
 *   E         “startAtOnce 自动发起”是否已消费（ref，防重复）
 *   I/I.current  授权流程进行中镜像；卸载时据此调用 onCancel
 *   L         onCancel 的 ref 镜像
 * 回调清单：
 *   R  发起浏览器授权（onSignIn 回调写 p/f；成功写 notice + signed_in）
 *   D  提交授权码（onSubmitCode）
 */

import { Fragment, useEffect, useRef, useState } from "react";
import { Dialog } from "./placeholders"; // tr @272172 —— 通用对话框外壳（占位）
import { McpExternalLink } from "./placeholders"; // Ch @266013 —— 外部文档链接（占位）

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** load() 返回的授权状态（signed_in 由成功分支本地翻转） */
export interface DesignStatus {
  /** 本会话是否提供 Claude Design 同步 */
  available?: boolean;
  /** 本会话能否完成授权 */
  can_sign_in_here?: boolean;
  /** 不可授权原因（can_sign_in_here=false 时展示） */
  reason?: string;
  signed_in?: boolean;
  [k: string]: unknown;
}

/** onSignIn 进度回调上报的授权页信息 */
export interface DesignSignInPages {
  /** 自动打开的授权页 URL */
  url?: string;
  /** 手动兜底授权页 URL */
  manualUrl?: string;
  /** true：优先使用 manualUrl（window 打开失败场景） */
  manualFirst?: boolean;
  [k: string]: unknown;
}

/** onSignIn 的内部精确签名（wiring 放宽后由组件入口窄化回来） */
type DesignSignInFn = (
  onPages: (pages: DesignSignInPages | null) => void,
) => Promise<{ ok: boolean; message?: string; [k: string]: unknown }>;

/**
 * 类型放宽 for ChatArea wiring：ChatArea 的 getDesignLoginDialog/designLogin
 * 返回值均为 unknown 形状，无法直接满足精确签名；load/onSignIn 整体放宽为
 * unknown，onSubmitCode 返回值放宽为 unknown；组件入口再窄化回精确形状
 * （仅类型层，运行时逻辑不变）。
 */
export interface DesignLoginDialogProps {
  load: unknown;
  /** 发起浏览器授权；onPages 为进度回调（授权页地址随时更新） */
  onSignIn: unknown;
  onSubmitCode: (code: string) => unknown;
  /** 卸载时若授权仍在进行中调用 */
  onCancel: () => void;
  onOpenUrl: (url: string) => void;
  /** true：状态可用时自动发起授权（仅一次） */
  startAtOnce?: boolean;
  onClose: () => void;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联
 *   var su @288156（S-aIPA，12 类）；Ee 子集 @278580；_i 子集 @285304
 * ════════════════════════════════════════════════════════════════════ */
const su = {
  body: "body_S-aIPA",
  intro: "intro_S-aIPA",
  closing: "closing_S-aIPA",
  closingLink: "closingLink_S-aIPA",
  status: "status_S-aIPA",
  good: "good_S-aIPA",
  dim: "dim_S-aIPA",
  unavailable: "unavailable_S-aIPA",
  actions: "actions_S-aIPA",
  help: "help_S-aIPA",
  link: "link_S-aIPA",
  manual: "manual_S-aIPA",
  codeRow: "codeRow_S-aIPA",
};

// Ee（IHCQeQ @278580）本文件用到的子集
const Ee = {
  formInput: "formInput_IHCQeQ",
  actionButton: "actionButton_IHCQeQ",
  primaryButton: "primaryButton_IHCQeQ",
};

// _i（XfsNxw @285304）本文件用到的子集
const _i = {
  error: "error_XfsNxw",
  notice: "notice_XfsNxw",
};

/* ════════════════════════════════════════════════════════════════════
 * 模块级常量 / 辅助（原符号与行号，逻辑 1:1）
 * ════════════════════════════════════════════════════════════════════ */

// cNt @288153 —— 独立 Claude Design 生命期说明
const cNt =
  "This sign-in is only for standalone Claude Design (claude.ai/design). It goes away when standalone closes, by December 14, 2026. Until then it still works, so sign in if /design-sync or /design consent sent you here.";

// vTe @288155 —— 详情支持文档
const vTe = "https://support.claude.com/en/articles/17440474";

// dNt @288171 —— 授权不可用原因（null = 可授权）
function dNt(e: DesignStatus): string | null {
  if (!e.available)
    return "Claude Design sync is not available in this session.";
  if (!e.can_sign_in_here)
    return e.reason ?? "The sign-in cannot complete from this session.";
  return null;
}

// Zu @178397 —— 不可见字符转义为可见符号（此处仅用于错误/状态文本清洗）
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

// Nm @190244 —— URL 白名单校验（仅 http/https 原样返回，其余 void）
function Nm(e: string): string | undefined {
  if (!e) return;
  try {
    const t = new URL(e);
    if (t.protocol === "http:" || t.protocol === "https:") return e;
    return;
  } catch {
    return;
  }
}

// _Te @288419 —— 错误 → 单行清洗文案
function _Te(e: unknown): string {
  return Zu(e instanceof Error ? e.message : String(e));
}

/* ════════════════════════════════════════════════════════════════════
 * $An → SignInCodeForm —— 行内授权码表单（@288347，1:1）
 * ════════════════════════════════════════════════════════════════════ */
function SignInCodeForm({
  pages: e,
  code: t,
  submitting: n,
  onCodeChange: i,
  onSubmit: o,
  onOpenUrl: r,
}: {
  pages: DesignSignInPages | null | undefined;
  code: string;
  submitting: boolean;
  onCodeChange: (value: string) => void;
  onSubmit: () => void;
  onOpenUrl: (url: string) => void;
}) {
  const s = e ? Nm(e.url ?? "") : void 0; // 自动打开页（可点击兜底）
  const a = e?.manualUrl ? Nm(e.manualUrl) : void 0; // 手动页（显示输入框）
  const l = e?.manualFirst === true && a !== void 0; // manualUrl 优先
  const c = l ? a : s; // 当前展示的链接
  return (
    <>
      <p className={su.help}>
        {l
          ? "Complete the sign-in in the browser window that opened; it ends on a page that shows a code to paste below. You have five minutes; closing this dialog cancels it."
          : "Complete the sign-in in the browser window that opened. You have five minutes; closing this dialog cancels it."}
        {c && (
          <>
            {" "}
            {"If no window opened,"}{" "}
            <a
              href={c}
              className={su.link}
              onClick={(d) => {
                d.preventDefault();
                r(c);
              }}
            >
              open the sign-in page
            </a>
            .
          </>
        )}
      </p>
      {a && (
        <div className={su.manual}>
          {l ? (
            <p className={su.help}>Paste the code here:</p>
          ) : (
            <p className={su.help}>
              {"Or"}{" "}
              <a
                href={a}
                className={su.link}
                onClick={(d) => {
                  d.preventDefault();
                  r(a);
                }}
              >
                sign in on a page that shows a code
              </a>
              , and paste the code here:
            </p>
          )}
          <div className={su.codeRow}>
            <input
              type="text"
              className={Ee.formInput}
              value={t}
              placeholder="Authorization code"
              aria-label="Authorization code"
              disabled={n}
              onChange={(d) => i(d.target.value)}
              onKeyDown={(d) => {
                if (d.key === "Enter") {
                  d.preventDefault();
                  o();
                }
              }}
            />
            <button
              type="button"
              className={Ee.actionButton}
              disabled={n || t.trim() === ""}
              onClick={o}
            >
              Submit
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * uNt → DesignLoginDialog
 * ════════════════════════════════════════════════════════════════════ */
export function DesignLoginDialog({
  load: eUnknown,
  onSignIn: tUnknown,
  onSubmitCode: n,
  onCancel: i,
  onOpenUrl: o,
  startAtOnce: r = false,
  onClose: s,
}: DesignLoginDialogProps) {
  // 类型放宽 for ChatArea wiring：内部窄化回精确形状（仅类型断言，运行时逻辑不变）
  const e = eUnknown as () => Promise<DesignStatus>;
  const t = tUnknown as DesignSignInFn;
  const [a, l] = useState<DesignStatus | null>(null); // 授权状态
  const [c, d] = useState<string | null>(null); // 错误文案
  const [u, h] = useState(false); // 浏览器授权进行中
  const [p, f] = useState<DesignSignInPages | null>(null); // 授权页进度
  const [g, y] = useState(""); // 授权码输入
  const [b, _] = useState(false); // 授权码提交中
  const [x, w] = useState<string | null>(null); // 成功提示

  const C = useRef<() => Promise<DesignStatus>>(e); // load 镜像
  C.current = e;
  const S = useRef<DesignSignInFn>(t); // onSignIn 镜像
  S.current = t;
  const E = useRef(false); // startAtOnce 自动发起是否已消费
  const I = useRef(false); // 授权流程进行中镜像
  I.current = u;
  const L = useRef<() => void>(i); // onCancel 镜像
  L.current = i;

  // 卸载时若授权仍在进行中 → 通知宿主取消
  useEffect(
    () => () => {
      if (I.current) L.current();
    },
    [],
  );

  // R —— 发起浏览器授权（进度回调写 p/f；成功写 notice + signed_in）
  async function R() {
    if (u) return;
    d(null);
    w(null);
    f(null);
    y("");
    h(true);
    try {
      const q = await S.current((F) => f(F));
      if (q.ok) {
        w("Design-system access authorized.");
        l((F) => F && { ...F, signed_in: true });
      } else {
        d(q.message ? Zu(q.message) : "The sign-in did not complete.");
      }
    } catch (q) {
      d(_Te(q));
    } finally {
      h(false);
      f(null);
    }
  }

  // D —— 提交授权码（Enter / Submit 共用）
  async function D() {
    const q = g.trim();
    if (q === "" || b) return;
    _(true);
    try {
      await n(q);
      y("");
    } catch (F) {
      d(_Te(F));
    } finally {
      _(false);
    }
  }

  // 挂载：查询授权状态；startAtOnce 且可授权时自动发起一次
  useEffect(() => {
    let q = false;
    return (
      C.current().then(
        (F) => {
          if (q) return;
          l(F);
          if (r && !E.current && dNt(F) === null) {
            E.current = true;
            void R();
          }
        },
        (F) => {
          if (!q) d(_Te(F));
        },
      ),
      () => {
        q = true;
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // V —— 授权不可用原因（null = 可授权）
  const V = a ? dNt(a) : null;

  return (
    <Dialog title="Claude Design" onClose={s} maxWidth={520}>
      <div className={su.body}>
        <p className={su.intro}>
          Authorize design-system access with your claude.ai account. This is
          separate from this session's sign-in and changes nothing else. The
          authorization is stored on this machine and used by every session on
          it.
        </p>
        {/* 独立 Claude Design 生命期说明 + 详情链接 */}
        <p className={su.closing}>
          {cNt} {" Details:"}{" "}
          <McpExternalLink
            href={vTe}
            openURL={o}
            className={su.closingLink}
          >
            {vTe}
          </McpExternalLink>
        </p>
        {c && <div className={_i.error} role="alert">{c}</div>}
        {x && <div className={_i.notice} role="status">{x}</div>}
        {a === null && !c && <p className={su.help}>Loading…</p>}
        {a && (
          <p className={su.status}>
            {"Status:"}{" "}
            <span className={a.signed_in ? su.good : su.dim}>
              {a.signed_in ? "Authorized" : "Not authorized"}
            </span>
          </p>
        )}
        {a && V && (
          <p className={su.unavailable} role="status">
            {Zu(V)}
          </p>
        )}
        {a && !V && (
          <div className={su.actions}>
            <button
              type="button"
              className={`${Ee.actionButton} ${Ee.primaryButton}`}
              disabled={u}
              onClick={() => void R()}
            >
              {u
                ? "Waiting for the sign-in in your browser…"
                : a.signed_in
                  ? "Sign in again"
                  : "Sign in with your claude.ai account"}
            </button>
            {/* 授权进行中：展示授权页兜底链接 + 授权码表单 */}
            {u && (
              <SignInCodeForm
                pages={p}
                code={g}
                submitting={b}
                onCodeChange={y}
                onSubmit={() => void D()}
                onOpenUrl={o}
              />
            )}
            {!u && a.signed_in && (
              <p className={su.help}>
                Signing in again replaces the stored authorization.
              </p>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
