/**
 * ChromeDialog —— Claude in Chrome 集成对话框（原版 webview 逆向还原）。
 *
 * 原始符号：KDt @ index.pretty.js 行 285902-286209（299 行，JSX 1:1 全量翻译）。
 * 子组件/辅助（均随文件完整还原）：
 *   vAn  @286199  已连接浏览器选择列表（CheckIcon 勾选当前项）
 *   cTe  @285896  浏览器数量 → 提示文案
 *   mAn  @285901  组织策略/WSL/订阅 → 不可用原因（null = 可用）
 *   gAn  @285905  hook：chromeStatus prop 变化时触发重新加载（非 busy 时）
 *   bAn  @285915  hook：浏览器列表加载/竞态/选中镜像（reloadAfterSwitch）
 *   ZW   @286245  错误 → 文案（云会话场景改写；Zu 清洗）
 *   Ip   @178439  文本清洗（Zu + ␤/␉ 可视化）；Nm @190244 URL 白名单
 *   gp   @282985  unconfirmed 原因文案（"the change"）
 *   Sh   @274554  开关组件（占位 pc）
 * 功能：状态区（connected/installed/paired_browser）、Extension 操作
 *       （Install / Manage permissions / Reconnect，经 Nm 白名单后
 *       onOpenUrl）、Browser 列表选择（onSelectBrowser + 切换后 reload）、
 *       Setting 区 “Enabled by default” 开关（onSetEnabledByDefault，
 *       pending/unconfirmed 双文案）、页脚 Learn more 链接。
 *
 * CSS 模块：
 *   Ql（OkLFVw 哈希，12 类）@285886 —— 本地内联；
 *   Ee（IHCQeQ @278580）子集：formField/formLabel/actionButton/
 *   optionGroup/scopeOption/scopeOptionSelected/scopeOptionText/
 *   scopeOptionLabel/scopeOptionDescription；_i（XfsNxw @285304）子集：
 *   error/notice/toggles/toggleRow/inert/toggleLabel。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect  ut=useCallback
 *            At=useMemo  m/k=createElement  me=Fragment
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   a/l       ChromeStatus|null（load 结果）
 *   c/d       状态加载失败文案（string|null）
 *   u/h       提示条（string|null，切换成功/pending 说明）
 *   p/f       “Enabled by default” 切换中（boolean）
 *   g/y       已点过 Install → 显示 reconnect 提示（boolean）
 *   b/_       浏览器切换失败文案（string|null）
 *   x/w       浏览器切换成功文案（string|null）
 *   C/S       正在切换的 device_id（string|null）
 *   E         load 的 ref 镜像；oe  状态加载竞态序号 ref
 *   L/R/D/V/q 来自 bAn：浏览器列表 / 加载失败 / markCurrent / startSwitch /
 *             reloadAfterSwitch；F  合并后的浏览器区错误文案
 *   I         a?.connected === true；X  gAn 返回的 prop 变化触发器
 *   Q/de/U    不可用原因 / 是否禁用操作 / “(requires extension)” 后缀
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { CheckIcon } from "./placeholders"; // Rb @255198 —— heroicons "Check"（占位）
import { Dialog } from "./placeholders"; // tr @272172 —— 通用对话框外壳（占位）
import { styles0c4GDA as Zw } from "../styles";

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** 已连接浏览器条目（bAn 维护 current 标记） */
export interface ChromeBrowserInfo {
  device_id: string;
  name: string;
  os_platform?: string;
  current?: boolean;
  [k: string]: unknown;
}

/** load() 返回的 Chrome 集成状态 */
export interface ChromeStatus {
  connected: boolean;
  installed: boolean;
  enabled_by_default: boolean;
  /** 组织策略/WSL/订阅三重门控（mAn 判定） */
  allowed?: boolean;
  wsl?: boolean;
  subscriber?: boolean;
  paired_browser?: string;
  urls: { install: string; permissions: string; reconnect: string };
  [k: string]: unknown;
}

/** onSetEnabledByDefault 的返回 */
export interface ChromeSetDefaultReply {
  dialog: ChromeStatus;
  unconfirmed?: "output" | "timeout" | "unexpected";
  pending?: boolean;
  [k: string]: unknown;
}

/**
 * 类型放宽 for ChatArea wiring：ChatArea 传入的 chromeStatus 为 string 快照、
 * load/loadBrowsers/onSetEnabledByDefault/onSelectBrowser 返回值均为 unknown
 * 形状，无法直接满足精确签名；此处放宽为 unknown，组件入口再窄化回精确形状
 * （仅类型层，运行时逻辑不变）。onOpenUrl 保持精确（调用方可赋值）。
 */
export interface ChromeDialogProps {
  /** 宿主当前状态快照；对象引用变化（非 busy）时触发重新加载 */
  chromeStatus: unknown;
  load: unknown;
  onSetEnabledByDefault: unknown;
  onOpenUrl: (url: string) => void;
  loadBrowsers: unknown;
  /** 返回配对后的浏览器名（可能为空 → 回退条目名） */
  onSelectBrowser: unknown;
  onClose: () => void;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联
 * ════════════════════════════════════════════════════════════════════ */

// Ql @285886（OkLFVw，12 类，styles.ts 未收录）
const Ql = {
  body: "body_OkLFVw",
  intro: "intro_OkLFVw",
  unavailable: "unavailable_OkLFVw",
  status: "status_OkLFVw",
  good: "good_OkLFVw",
  warn: "warn_OkLFVw",
  dim: "dim_OkLFVw",
  actions: "actions_OkLFVw",
  hint: "hint_OkLFVw",
  help: "help_OkLFVw",
  current: "current_OkLFVw",
  link: "link_OkLFVw",
};

// Ee（IHCQeQ @278580）本文件用到的子集
const Ee = {
  formField: "formField_IHCQeQ",
  formLabel: "formLabel_IHCQeQ",
  actionButton: "actionButton_IHCQeQ",
  optionGroup: "optionGroup_IHCQeQ",
  scopeOption: "scopeOption_IHCQeQ",
  scopeOptionSelected: "scopeOptionSelected_IHCQeQ",
  scopeOptionText: "scopeOptionText_IHCQeQ",
  scopeOptionLabel: "scopeOptionLabel_IHCQeQ",
  scopeOptionDescription: "scopeOptionDescription_IHCQeQ",
};

// _i（XfsNxw @285304）本文件用到的子集
const _i = {
  error: "error_XfsNxw",
  notice: "notice_XfsNxw",
  toggles: "toggles_XfsNxw",
  toggleRow: "toggleRow_XfsNxw",
  inert: "inert_XfsNxw",
  toggleLabel: "toggleLabel_XfsNxw",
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

// Zu @178397 —— 不可见字符转义为可见符号（ZW/Ip 共用）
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

// Ip @178439 —— 文本清洗：Zu + 换行/制表符可视化
function Ip(e: string): string {
  return Zu(e).replace(/\n/g, "\u2424").replace(/\t/g, "\u2409");
}

// Nm @190244 —— URL 白名单校验（仅 http/https 原样返回）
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

// cTe @285896 —— 浏览器数量 → 列表提示文案
function cTe(e: ChromeBrowserInfo[]): string {
  if (e.length === 0)
    return "No browsers are connected. Open Chrome with the Claude extension and make sure you're signed in to the same claude.ai account.";
  return e.length === 1
    ? "One browser is connected:"
    : `Choose which browser to use (${e.length} connected):`;
}

// qDt @285899 —— 文档链接
const qDt = "https://code.claude.com/docs/en/chrome";

// mAn @285901 —— 组织策略/WSL/订阅 → 不可用原因（null = 可用）
function mAn(e: ChromeStatus): string | null {
  if (!e.allowed) return "Claude in Chrome is turned off by your organization.";
  if (e.wsl) return "Claude in Chrome is not supported in WSL at this time.";
  if (!e.subscriber)
    return "Claude in Chrome requires a claude.ai subscription.";
  return null;
}

// gAn @285905 —— hook：prop 状态变化（非 busy、已加载）时触发回调
function gAn(
  e: ChromeStatus | null,
  t: boolean,
  n: () => void,
): () => void {
  const i = useRef<ChromeStatus | null>(e); // 最新 prop
  i.current = e;
  const o = useRef<ChromeStatus | null>(e); // 上次已同步的 prop
  useEffect(() => {
    if (!t || e === o.current) return;
    o.current = e;
    n();
  });
  // 返回：重置基线（busy 期间的变化不触发回调）
  return useCallback(() => {
    o.current = i.current;
  }, []);
}

// bAn @285915 —— hook：浏览器列表加载/竞态守卫/选中镜像
function bAn(e: boolean, t: () => Promise<ChromeBrowserInfo[]>) {
  const [n, i] = useState<ChromeBrowserInfo[] | null>(null); // 浏览器列表
  const [o, r] = useState<unknown>(null); // 加载失败
  const s = useRef<() => Promise<ChromeBrowserInfo[]>>(t); // loadBrowsers 镜像
  s.current = t;
  const a = useRef(0); // 竞态序号
  // connected 变化时重新加载列表
  useEffect(() => {
    if (!e) return;
    let u = false;
    const h = ++a.current;
    return (
      s.current().then(
        (p) => {
          if (!u && h === a.current) {
            i(p);
            r(null);
          }
        },
        (p: unknown) => {
          if (!u && h === a.current) r(p);
        },
      ),
      () => {
        u = true;
      }
    );
  }, [e]);
  // markCurrent —— 本地打上 current 标记（等待 reloadAfterSwitch 校准）
  const l = useCallback((u: string) => {
    i(
      (h) =>
        h?.map((p) => ({ ...p, current: p.device_id === u })) ?? h,
    );
  }, []);
  // reloadAfterSwitch —— 切换完成后重新拉取；空列表时保留本地标记
  const c = useCallback(
    async (u?: string) => {
      const h = ++a.current;
      try {
        const p = await s.current();
        if (h !== a.current) return;
        if (p.length === 0) {
          if (u !== void 0) l(u);
          return;
        }
        i(
          u === void 0
            ? p
            : p.map((f) => ({ ...f, current: f.device_id === u })),
        );
        r(null);
      } catch {
        // 源码吞掉刷新异常
      }
    },
    [l],
  );
  // startSwitch —— 使在途请求失效并清掉错误
  const d = useCallback(() => {
    ++a.current;
    r(null);
  }, []);
  return {
    browsers: n,
    loadError: o,
    markCurrent: l,
    startSwitch: d,
    reloadAfterSwitch: c,
  };
}

// ZW @286245 —— 错误 → 文案（云会话场景改写；其余 Zu 清洗）
function ZW(e: unknown): string {
  const t = e instanceof Error ? e.message : String(e);
  return t.includes("not available in a cloud-hosted session")
    ? "Claude in Chrome can't be set up from here while this session runs in the cloud."
    : Zu(t);
}

/* ════════════════════════════════════════════════════════════════════
 * vAn → BrowserOptionList —— 已连接浏览器选择列表（@286199，1:1）
 * ════════════════════════════════════════════════════════════════════ */
function BrowserOptionList({
  browsers: e,
  selecting: t,
  disabled: n,
  onSelect: i,
}: {
  browsers: ChromeBrowserInfo[];
  selecting: string | null;
  disabled: boolean;
  onSelect: (browser: ChromeBrowserInfo) => void;
}) {
  return (
    <div className={Ee.optionGroup}>
      {e.map((o) => (
        <button
          type="button"
          key={o.device_id}
          className={`${Ee.scopeOption} ${o.current ? Ee.scopeOptionSelected : ""}`}
          aria-pressed={o.current}
          disabled={n}
          onClick={() => {
            if (!o.current) i(o);
          }}
        >
          <div className={Ee.scopeOptionText}>
            <span className={Ee.scopeOptionLabel}>{Ip(o.name)}</span>
            <span className={Ee.scopeOptionDescription}>
              {Ip(o.os_platform ?? "unknown OS")}
              {o.current ? " · current" : ""}
              {t === o.device_id ? " · switching…" : ""}
            </span>
          </div>
          <span className={Ql.current} aria-hidden="true">
            {o.current && <CheckIcon />}
          </span>
        </button>
      ))}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * KDt → ChromeDialog
 * ════════════════════════════════════════════════════════════════════ */
export function ChromeDialog({
  chromeStatus: eUnknown,
  load: tUnknown,
  onSetEnabledByDefault: nUnknown,
  onOpenUrl: i,
  loadBrowsers: oUnknown,
  onSelectBrowser: rUnknown,
  onClose: s,
}: ChromeDialogProps) {
  // 类型放宽 for ChatArea wiring：内部窄化回精确形状（仅类型断言，运行时逻辑不变）
  const e = eUnknown as ChromeStatus | null;
  const t = tUnknown as () => Promise<ChromeStatus>;
  const n = nUnknown as (enabled: boolean) => Promise<ChromeSetDefaultReply>;
  const o = oUnknown as () => Promise<ChromeBrowserInfo[]>;
  const r = rUnknown as (
    deviceId: string,
  ) => Promise<string | null | undefined>;
  const [a, l] = useState<ChromeStatus | null>(null); // 集成状态
  const [c, d] = useState<string | null>(null); // 状态加载失败
  const [u, h] = useState<string | null>(null); // 提示条
  const [p, f] = useState(false); // 切换中
  const [g, y] = useState(false); // 已点过 Install
  const [b, _] = useState<string | null>(null); // 切换失败
  const [x, w] = useState<string | null>(null); // 切换成功
  const [C, S] = useState<string | null>(null); // 正在切换的 device_id

  const E = useRef<() => Promise<ChromeStatus>>(t); // load 镜像
  E.current = t;

  const I = a?.connected === true;
  // 浏览器列表 hook（connected 才加载）
  const {
    browsers: L,
    loadError: R,
    markCurrent: D,
    startSwitch: V,
    reloadAfterSwitch: q,
  } = bAn(I, o);
  // 浏览器区错误 = 切换错误 ?? 列表加载错误
  const F = b ?? (R === null ? null : ZW(R));

  // z —— 切换浏览器：乐观标记 → onSelectBrowser → 成功文案 → reload
  async function z(We: ChromeBrowserInfo) {
    if (C !== null) return;
    _(null);
    V();
    w(null);
    S(We.device_id);
    let Ue: string | undefined;
    try {
      const Be = await r(We.device_id);
      Ue = We.device_id;
      D(We.device_id);
      w(`Now using browser "${Ip(Be ?? We.name)}" for Chrome actions.`);
      await te();
    } catch (Be) {
      _(`Couldn't switch browser: ${ZW(Be)}`);
    } finally {
      S(null);
    }
    await q(Ue);
  }

  const oe = useRef(0); // 状态加载竞态序号
  // te —— 重新拉取集成状态（竞态守卫；installed 后撤掉 install 提示）
  const te = useCallback(async () => {
    const We = ++oe.current;
    try {
      const Ue = await E.current();
      if (We !== oe.current) return;
      l(Ue);
      if (Ue.installed) y(false);
    } catch (Ue) {
      if (We === oe.current) d(ZW(Ue));
    }
  }, []);

  // pe —— 经 Nm 白名单后打开 URL（非法协议静默丢弃）
  function pe(We: string) {
    const Ue = Nm(We);
    if (Ue !== void 0) i(Ue);
  }

  // 挂载：初始加载（卸载后丢弃）
  useEffect(() => {
    let We = false;
    return (
      E.current().then(
        (Ue) => {
          if (!We) l(Ue);
        },
        (Ue) => {
          if (!We) d(ZW(Ue));
        },
      ),
      () => {
        We = true;
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // X —— chromeStatus prop 变化（非 busy、已加载）→ 重新加载
  const X = gAn(e, !p && a !== null, () => void te());

  // O —— 切换 “Enabled by default”（乐观更新 → 服务端结果 → 双文案）
  async function O(We: boolean) {
    if (p || !a) return;
    X();
    oe.current++;
    d(null);
    h(null);
    f(true);
    l((Ue) => Ue && { ...Ue, enabled_by_default: We });
    try {
      const Ue = await n(We);
      l(Ue.dialog);
      h(
        Ue.unconfirmed
          ? `${gp(Ue.unconfirmed, "the change")}, and this session still shows the previous value. Try again, or reopen this dialog to check.`
          : Ue.pending
            ? "Saved, but this session still shows the previous value. It may not have picked the change up yet; reopen this dialog to check."
            : null,
      );
    } catch (Ue) {
      d(ZW(Ue));
      await te();
    } finally {
      f(false);
    }
  }

  const Q = a ? mAn(a) : null; // 不可用原因
  const de = p || Q !== null; // 操作禁用
  const U = a && !a.installed ? " (requires extension)" : "";

  return (
    <Dialog title="Claude in Chrome" onClose={s} maxWidth={520}>
      <div className={Ql.body}>
        <p className={Ql.intro}>
          Claude in Chrome works with the Chrome extension to let you control
          your browser directly from Claude Code. Navigate websites, fill
          forms, capture screenshots, record GIFs, and debug with console logs
          and network requests.
        </p>
        {c && <div className={_i.error} role="alert">{c}</div>}
        {u && <div className={_i.notice} role="status">{u}</div>}
        {a === null && !c && <p className={Ql.help}>Loading…</p>}
        {a && Q && (
          <p className={Ql.unavailable} role="status">
            {Q}
          </p>
        )}
        {/* 状态区：会话连接 / 扩展安装 / 配对浏览器 */}
        {a && !Q && (
          <div className={Ee.formField}>
            <span className={Ee.formLabel}>Status</span>
            <p className={Ql.status}>
              {"Claude in Chrome in this session:"}{" "}
              <span className={a.connected ? Ql.good : Ql.dim}>
                {a.connected ? "Enabled" : "Disabled"}
              </span>
            </p>
            <p className={Ql.status}>
              {"Extension:"}{" "}
              <span className={a.installed ? Ql.good : Ql.warn}>
                {a.installed ? "Installed" : "Not detected"}
              </span>
            </p>
            {a.connected && a.paired_browser && (
              <p className={Ql.status}>
                {"Browser:"}{" "}
                <span className={Ql.good}>{Ip(a.paired_browser)}</span>
              </p>
            )}
          </div>
        )}
        {/* Extension 操作区 */}
        {a && (
          <div className={Ee.formField}>
            <span className={Ee.formLabel}>Extension</span>
            <div className={Ql.actions}>
              {!a.installed && (
                <button
                  type="button"
                  className={Ee.actionButton}
                  disabled={de}
                  onClick={() => {
                    y(true);
                    pe(a.urls.install);
                  }}
                >
                  Install Chrome extension
                </button>
              )}
              <button
                type="button"
                className={Ee.actionButton}
                disabled={de}
                onClick={() => pe(a.urls.permissions)}
              >
                {"Manage permissions"}
                <span className={Ql.dim}>{U}</span>
              </button>
              <button
                type="button"
                className={Ee.actionButton}
                disabled={de}
                onClick={() => {
                  pe(a.urls.reconnect);
                  te();
                }}
              >
                {"Reconnect extension"}
                <span className={Ql.dim}>{U}</span>
              </button>
            </div>
            {g && (
              <p className={Ql.hint}>
                Once installed, choose "Reconnect extension" to connect.
              </p>
            )}
          </div>
        )}
        {/* Browser 列表区（仅已连接时） */}
        {a && I && (
          <div className={Ee.formField}>
            <span className={Ee.formLabel}>Browser</span>
            {F && <div className={_i.error} role="alert">{F}</div>}
            {x && <div className={_i.notice} role="status">{x}</div>}
            {L === null && !F && (
              <p className={Ql.help}>Looking for connected browsers…</p>
            )}
            {L !== null && <p className={Ql.help}>{cTe(L)}</p>}
            {L !== null && L.length > 0 && (
              <BrowserOptionList
                browsers={L}
                selecting={C}
                disabled={C !== null || p}
                onSelect={(We) => void z(We)}
              />
            )}
          </div>
        )}
        {/* Setting 区：Enabled by default 开关 */}
        {a && (
          <div className={Ee.formField}>
            <span className={Ee.formLabel}>Setting</span>
            <div className={_i.toggles}>
              <div
                className={`${_i.toggleRow} ${de ? _i.inert : ""}`}
                role="switch"
                aria-checked={a.enabled_by_default}
                aria-disabled={de}
                tabIndex={de ? -1 : 0}
                onClick={() => {
                  if (!de) O(!a.enabled_by_default);
                }}
                onKeyDown={(We) => {
                  if ((We.key === "Enter" || We.key === " ") && !de) {
                    We.preventDefault();
                    O(!a.enabled_by_default);
                  }
                }}
              >
                <span className={_i.toggleLabel}>Enabled by default</span>
                <Sh isOn={a.enabled_by_default} isLocked={de} />
              </div>
            </div>
            <p className={Ql.help}>
              When on, Claude in Chrome connects in the sessions open in this
              window and in every new session, here and outside this editor.
              When off, it connects here only when you use @browser.
            </p>
          </div>
        )}
        {/* 站点权限说明 */}
        {a && !Q && (
          <p className={Ql.help}>
            Site-level permissions are inherited from the Chrome extension.
            Manage permissions in the Chrome extension settings to control
            which sites Claude can browse, click, and type on.
          </p>
        )}
        <a
          href={qDt}
          className={Ql.link}
          onClick={(We) => {
            We.preventDefault();
            i(qDt);
          }}
        >
          Learn more about Claude in Chrome
        </a>
      </div>
    </Dialog>
  );
}
