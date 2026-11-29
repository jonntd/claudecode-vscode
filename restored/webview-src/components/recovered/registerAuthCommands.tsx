/**
 * 注册 login/logout 命令 —— 原 MIt @5277827(restored/webview/index.pretty.js
 * 271629-271632;字符偏移对 restored/webview/index.original.js)。
 *
 * 语义(逐字对齐原版):
 *   MIt 把 login/logout 注册进 "Settings" 分组(经 DIt,同时维护
 *   `${id}-alias` 的 filterOnly 斜杠别名;别名仅当命令不在宣告列表
 *   hA 中时注册,已在列表则注销既有别名):
 *     - login 用哪个定义:o && !v8(t)(要求网关登录且登录入口不可用)
 *       → S8n("Sign in to Cloud gateway"),否则 C8n("Switch account")。
 *       注册条件 = v8(t) || o;处理器 i.showLogin。
 *     - logout = k8n("Sign out"),注册条件 = VC(t)(非 3p 且未跳过登录);
 *       处理器 i.signOut。
 *   DIt 语义:已注册且(不需要注册 n=假 或 label 变了)→ 先注销主命令与
 *   别名两条;不注册(n=假)则到此返回;label 变了则重注册主命令;别名按
 *   宣告列表(hA)有无增删。
 *
 * 依赖簇:DIt/S8n/C8n/k8n/v8 原版随调用簇一并丢失,此处完整转写并导出;
 *   VC 是 v8 的依赖,同批转写。hA 已在 webview-src/slashCommands.ts 还原
 *   (原 hA @5275310)→ 直接 import,不重复转写。唯一调用点(原 pretty
 *   309030):MIt(t.commandRegistry, t.authStatus.value, t.slashCommands.value,
 *   { showLogin, signOut }, t.gatewaySignInOffered)。
 */

import { hA, pW, type AdvertisedCommand } from "../../slashCommands";
import { aW } from "../ChatAreaParts";

/** 认证状态形态(VC/v8 入参;调用点传 authStatus.value,可为 null) */
export interface AuthStatusLike {
  authMethod?: unknown;
  skipLogin?: unknown;
  organizationSignIn?: unknown;
}

/** 注册进 Settings 组的命令记录(原 registerAction 首参/command 形态) */
export interface AuthCommandAction {
  id: string;
  label: string;
  description?: string;
  aliases?: string[];
  filterOnly?: boolean;
}

/** 原版 commandRegistry(原 253098 起)中 DIt 实际用到的三个方法 */
export interface AuthCommandRegistry {
  getCommand(id: string): AuthCommandAction | undefined;
  registerAction(action: AuthCommandAction, group: string, handler: () => void): void;
  unregisterAction(id: string, group?: string): void;
}

/** C8n/S8n/k8n 命令定义形态 */
export interface AuthCommandDef {
  id: string;
  label: string;
  description: string;
}

/** MIt 第 4 参:两命令的处理器(pretty 309028-309029) */
export interface AuthCommandHandlers {
  showLogin: () => void;
  signOut: () => void;
}

const x8n = "Log in with a different account"; // @5277016(pretty 271595)
const w8n = "Sign out of Claude on this computer"; // @5277054(pretty 271596)

// 与 recovered/loginCommandDefs.tsx 可能重复,集成时去重(pretty 271600-271606)
/** C8n @5277162 —— 未要求网关时的 login 命令 */
export const C8n: AuthCommandDef = { id: "login", label: "Switch account", description: x8n };
/** S8n —— 要求网关登录(pretty 271601-271605)时的 login 命令 */
export const S8n: AuthCommandDef = {
  id: "login",
  label: "Sign in to Cloud gateway",
  description: "Sign in to the gateway in your settings",
};
/** k8n —— logout 命令 */
export const k8n: AuthCommandDef = { id: "logout", label: "Sign out", description: w8n };

// 与 recovered/VC.tsx 可能重复,集成时去重(pretty 190024-190026)
/** VC @3663511 —— 非 3p 且未跳过登录(logout 注册条件) */
export function VC(e: AuthStatusLike | null | undefined): boolean {
  return e?.authMethod !== "3p" && e?.skipLogin !== true;
}

// 与 recovered/v8.tsx 可能重复,集成时去重(pretty 190027-190029)
/** v8 @3663573 —— 登录入口可用:VC(e) 或组织登录中 */
export function v8(e: AuthStatusLike | null | undefined): boolean {
  return VC(e) || e?.organizationSignIn === true;
}

// 与 recovered/DIt.tsx 可能重复,集成时去重(pretty 271607-271627)
/** DIt @5277373 —— 注册/注销一个 Settings 命令及其 `${id}-alias` filterOnly 别名 */
export function DIt(
  e: AuthCommandRegistry,
  t: AuthCommandDef,
  n: boolean,
  i: AdvertisedCommand[] | undefined,
  o: () => void,
): void {
  const r = `${t.id}-alias`;
  const s = e.getCommand(t.id);
  if (s !== undefined && (!n || s.label !== t.label)) {
    e.unregisterAction(t.id);
    e.unregisterAction(r);
  }
  if (!n) return;
  if (s?.label !== t.label) {
    e.registerAction({ id: t.id, label: t.label, description: t.description }, "Settings", o);
  }
  const a = !hA(i, t.id);
  const l = e.getCommand(r) !== undefined;
  if (a && !l) {
    e.registerAction(
      { id: r, label: `/${t.id}`, description: t.description, filterOnly: true },
      "Settings",
      o,
    );
  } else if (!a && l) {
    e.unregisterAction(r);
  }
}

// 与 recovered/MIt.tsx 可能重复,集成时去重(pretty 271629-271632)
/** MIt @5277827 —— registerAuthCommands:注册 login/logout(DIt×2) */
export function registerAuthCommands(
  e: AuthCommandRegistry,
  t: AuthStatusLike | null,
  n: AdvertisedCommand[] | undefined,
  i: AuthCommandHandlers,
  o: boolean = false,
): void {
  const r = o && !v8(t) ? S8n : C8n;
  DIt(e, r, v8(t) || o, n, i.showLogin);
  DIt(e, k8n, VC(t), n, i.signOut);
}

/* ------------------------------------------------------------------ */
/* CLI 宣告斜杠命令注册族(原 RIt 簇 @271517-271600,与 MIt 同模块区域;      */
/* 2026-11-23 还原——/context 挂账收口:ContextUsageDialog 此前为死代码)     */
/* ------------------------------------------------------------------ */

/** 声明命令形态(CLI claudeConfig.commands 项;宽松读取) */
export interface DeclaredCommand {
  name?: string;
  aliases?: string[];
  builtin?: boolean;
  description?: unknown;
  argumentHint?: unknown;
  plugin?: unknown;
}

/** Ay @178750 —— 递归清洗任意 JSON 值(字符串做 bidi 替换,数组/对象递归,其余原样) */
function Ay(e: unknown, t: (s: string) => string, n = false): unknown {
  if (typeof e === "string") return t(e);
  if (Array.isArray(e)) return e.map((i) => Ay(i, t, n));
  if (e !== null && typeof e === "object") {
    const i: Record<string, unknown> = {};
    for (const [o, r] of Object.entries(e as Record<string, unknown>))
      Object.defineProperty(i, n ? t(o) : o, { value: Ay(r, t, n), enumerable: true, writable: true, configurable: true });
    return i;
  }
  return e;
}

/** KWt @178733 —— bidi 控制字符( PluginsDialog 同款正则) */
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/** Lt @178734 —— 命令菜单文本清洗(bidi 控制字符 → \uXXXX) */
function Lt(e: unknown): unknown {
  return Ay(e, (t) => t.replace(KWt, (n) => `\\u${n.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`));
}

/** Ig @270230 —— 插件来源标签(aW=名字串接,见 ChatAreaParts) */
function Ig(e: string[], t = "From"): string {
  return `${t} ${aW(e)}`;
}

/** fp @271508 —— webview 侧斜杠命令 id 全表(静态注册/RIt 动态注册共用 id 空间,RIt 清理豁免) */
export const fp = {
  btw: "slash-command-btw",
  chrome: "slash-command-chrome",
  bug: "slash-command-bug",
  designLogin: "slash-command-design-login",
  feedback: "slash-command-feedback",
  help: "slash-command-help",
  skills: "slash-command-skills",
  tasks: "slash-command-tasks",
  terminal: "slash-command-terminal",
  remoteControl: "slash-command-remote-control",
  copy: "slash-command-copy",
  export: "slash-command-export",
  status: "slash-command-status",
  plan: "slash-command-plan",
} as const;
/** IIt @271522 —— fp 全集(静态注册永不注销,RIt 陈旧清理时豁免) */
export const IIt: ReadonlySet<string> = new Set(Object.values(fp));

/** OIe @271542 —— 宣告命令 → {cmd, invocation}(重名命令用 `provider:name` 别名调用形态) */
export function OIe(e: DeclaredCommand[]): Array<{ cmd: DeclaredCommand; invocation: string }> {
  const t = new Map<string, number>();
  for (const n of e) t.set(n.name as string, (t.get(n.name as string) ?? 0) + 1);
  return e.map((n) => {
    const i = n.aliases?.find((r) => r.endsWith(`:${n.name}`));
    const o = (t.get(n.name as string) ?? 0) > 1;
    return { cmd: n, invocation: o && i ? i : (n.name as string) };
  });
}

/** TIt @271553 —— pick 处理工厂:usage/context 未被 CLI 宣告覆盖时拦截为 IDE 对话框,其余原样提交 */
export function TIt(
  e: AdvertisedCommand[] | undefined,
  t: string,
  n: { openUsageDialog: () => void; openContextDialog?: (() => void) | undefined; submit: (text: string) => void },
): { run: () => void; opensIdeDialog: boolean } | (() => void) {
  if (t === "usage" && !pW(e, "usage")) return { run: n.openUsageDialog, opensIdeDialog: true };
  if (t === "context" && n.openContextDialog !== undefined && !pW(e, "context")) return { run: n.openContextDialog, opensIdeDialog: true };
  return () => n.submit(`/${t}`);
}

/** 批量注册面(registerActions;store commandRegistry 已按原版补齐) */
export interface AuthCommandRegistryWithBatch extends AuthCommandRegistry {
  registerActions(entries: Array<{ command: Record<string, unknown>; action: () => void }>, section: string): void;
}

/** EIt @271572 —— registry → 上轮已注册 id 集(WeakMap;陈旧清理用) */
const EIt = new WeakMap<AuthCommandRegistryWithBatch, Set<string>>();

/** RIt @271561 —— 宣告命令注册进 "Slash Commands" 组:批量 upsert + 陈旧 id 清理(IIt 豁免) */
export function RIt(
  e: AuthCommandRegistryWithBatch,
  t: DeclaredCommand[],
  n: ReadonlySet<string>,
  i: (cmd: DeclaredCommand, invocation: string) => { run: () => void; opensIdeDialog: boolean } | (() => void),
): void {
  const o = new Set<string>();
  const r: Array<{ command: Record<string, unknown>; action: () => void }> = [];
  for (const { cmd: a, invocation: l } of OIe(t)) {
    const c = `slash-command-${l}`;
    o.add(c);
    const d = i(a, l);
    r.push({
      command: {
        id: c,
        label: Lt(`/${l}`),
        description: Lt(a.description),
        argumentHint: Lt(a.argumentHint || undefined),
        aliases: Lt(a.aliases),
        ...(a.plugin !== undefined && { origin: Ig([a.plugin as string]) }),
        ...(typeof d !== "function" && { opensIdeDialog: d.opensIdeDialog }),
      },
      action: typeof d === "function" ? d : d.run,
    });
  }
  e.registerActions(r, "Slash Commands");
  const s = EIt.get(e) ?? new Set();
  for (const a of s) if (!o.has(a) && !n.has(a)) e.unregisterAction(a, "Slash Commands");
  EIt.set(e, o);
}
