/**
 * slashCommands.ts —— 斜杠命令解析器真身（原 QLt @5338413 + nIn 表 @5336528）。
 *
 * 覆盖：Pse（name/args 切分）、Ob（registry 对话框表项）、hA/pW/LIt（advertised
 * 门控）、nIn（25 类命令）、QLt（解析 + 门控 + answer）、NIt（账号不可用文案）、
 * gp（sandbox 确认失败文案）、复制栈（qLt/YEn/ZEn/GEn/jLt/bW + KEn/qEn 常量）。
 * 逻辑逐行对齐原版；纯函数（宿主/会话以参数注入）以便单测。
 */

/* ------------------------------------------------------------------ */
/* Pse @5274343 —— "/name args" → {name, args}                          */
/* ------------------------------------------------------------------ */
export function Pse(e: string): { name: string; args: string } {
  const t = e.startsWith("/") ? e.slice(1) : e;
  const n = t.search(/\s/);
  if (n === -1) return { name: t, args: "" };
  return { name: t.slice(0, n), args: t.slice(n + 1).trim() };
}

/* ------------------------------------------------------------------ */
/* advertised 门控（原 hA @5275310 / pW @5275479 / LIt）                 */
/* ------------------------------------------------------------------ */
/** 宣告命令项形态（原版宽松读取） */
export interface AdvertisedCommand {
  name?: string;
  aliases?: string[];
  builtin?: boolean;
}

const _8n = new Set(["mcp", "config", "settings", "model", "usage", "context"]);

export function hA(e: AdvertisedCommand[] | undefined, t: string): boolean {
  return e?.some((n) => n.name === t || n.aliases?.includes(t)) ?? false;
}

export function pW(e: AdvertisedCommand[] | undefined, t: string): boolean {
  if (e === undefined) return false;
  const n = e.find((o) => o.name === t || o.aliases?.includes(t));
  if (n === undefined) return false;
  if (!e.some((o) => o.builtin === true)) return _8n.has(t);
  if (e.some((o) => o.builtin === true && o.name === t)) return false;
  return n.builtin !== true;
}

/** LIt —— 非 slash 前缀门控：宣告里有 builtin 且该命令被覆盖 → 允许原文发送 */
export function LIt(e: AdvertisedCommand[] | undefined, t: string): boolean {
  const n = kIt(t)?.commandName;
  return n !== undefined && e !== undefined && e.some((i) => i.builtin === true) && pW(e, n);
}

/** kIt @5274343 —— 斜杠命令 + (MCP) 后缀解析（LIt 依赖） */
export function kIt(e: string): { commandName: string; args: string; isMcp: boolean } | null {
  const t = e.trim();
  if (!t.startsWith("/")) return null;
  const { name: n, args: i } = Pse(t);
  if (!n) return null;
  const o = "(MCP)";
  if (i === o) return { commandName: `${n} ${o}`, args: "", isMcp: true };
  if (i.startsWith(o) && /\s/.test(i.charAt(o.length))) return { commandName: `${n} ${o}`, args: i.slice(o.length).trimStart(), isMcp: true };
  return { commandName: n, args: i, isMcp: false };
}

/* ------------------------------------------------------------------ */
/* Ob @5336398 —— registry 命令表项工厂                                 */
/* ------------------------------------------------------------------ */
export interface QLtContext {
  advertised?: AdvertisedCommand[];
  advertisedIsKept?: boolean;
  registry?: { getCommand?: (id: string) => unknown };
  permissionRequestPending?: boolean;
  remoteControlOffered?: boolean;
  loginActionsOffered?: boolean;
  signInOffered?: boolean;
  chromeOffered?: boolean;
}

export type CommandAnswer =
  | { kind: "status" }
  | { kind: "copy"; args: string }
  | { kind: "remote-control" }
  | { kind: "skills" }
  | { kind: "account"; name: "login" | "logout"; offered: boolean }
  | { kind: "tasks" }
  | { kind: "design-login" }
  | { kind: "chrome" }
  | { kind: "sandbox"; action: { kind: "open" } | { kind: "exclude"; pattern: string } }
  | { kind: "side-question"; question: string }
  | { kind: "export"; args: string }
  | { kind: "plan"; args: string }
  | { kind: "feedback"; report: string }
  | { kind: "dialog"; id: string };

interface TableEntry {
  names: string[];
  argument: "bare" | "any";
  ignoreCase?: boolean;
  yieldsToAnyAdvertised?: boolean;
  needsAdvertisedList?: boolean;
  applies?: (t: QLtContext) => boolean;
  answer: (args: string, t: QLtContext) => CommandAnswer | undefined;
}

function Ob(e: string, t: string[]): TableEntry {
  return {
    names: t,
    argument: "bare",
    applies: (n) => n.registry?.getCommand?.(e) !== undefined,
    answer: () => ({ kind: "dialog", id: e }),
  };
}

/** $7 @5334759 —— tasks（原 var eIn：names 含 bashes 别名） */
const $7: { name: string; aliases: string[] } = { name: "tasks", aliases: ["bashes"] };

/* nIn @5336528 —— 斜杠命令表（顺序敏感，与原版一致） */
export var nIn: TableEntry[] = [
  { names: ["status"], argument: "bare", answer: () => ({ kind: "status" }) },
  { names: ["copy"], argument: "any", answer: (e) => ({ kind: "copy", args: e }) },
  {
    names: ["remote-control", "rc"],
    argument: "bare",
    yieldsToAnyAdvertised: true,
    applies: (e) => e.remoteControlOffered === true,
    answer: () => ({ kind: "remote-control" }),
  },
  { names: ["skills"], argument: "bare", answer: () => ({ kind: "skills" }) },
  ...(["login", "logout"] as const).map(
    (e): TableEntry => ({
      names: [e],
      argument: "bare",
      yieldsToAnyAdvertised: true,
      answer: (_args, n) => ({ kind: "account", name: e, offered: e === "login" ? (n.signInOffered === true) : (n.loginActionsOffered === true) }),
    }),
  ),
  { names: [$7.name, ...$7.aliases], argument: "any", answer: () => ({ kind: "tasks" }) },
  { names: ["design-login"], argument: "bare", applies: (e) => e.loginActionsOffered === true, answer: () => ({ kind: "design-login" }) },
  { names: ["chrome"], argument: "bare", applies: (e) => e.chromeOffered === true, answer: () => ({ kind: "chrome" }) },
  {
    names: ["sandbox"],
    argument: "any",
    answer: (e) => {
      if (e === "") return { kind: "sandbox", action: { kind: "open" } };
      const t = /^exclude\s+(\S.*)$/s.exec(e)?.[1]?.trim().replace(/^["']|["']$/g, "").trim();
      return t ? { kind: "sandbox", action: { kind: "exclude", pattern: t } } : undefined;
    },
  },
  { names: ["btw"], ignoreCase: true, argument: "any", answer: (e) => ({ kind: "side-question", question: e }) },
  { names: ["export"], argument: "any", answer: (e) => ({ kind: "export", args: e }) },
  { names: ["plan"], argument: "any", needsAdvertisedList: true, answer: (e) => ({ kind: "plan", args: e }) },
  { names: ["bug", "feedback"], argument: "any", answer: (e) => ({ kind: "feedback", report: e }) },
  Ob("mcp-config", ["mcp"]),
  Ob("general-config", ["config", "settings"]), // Ose="general-config" @5275330
  Ob("hooks-config", ["hooks"]),
  Ob("memory", ["memory"]),
  Ob("permission-rules", ["permissions", "allowed-tools"]),
  Ob("plugins", ["plugin", "plugins", "marketplace"]),
  Ob("rewind", ["rewind", "checkpoint", "undo"]),
  Ob("resume-conversation", ["resume", "continue"]),
  Ob("browse-slash-commands", ["help"]),
  { ...Ob("model", ["model"]), applies: (e) => e.registry?.getCommand?.("model") !== undefined && e.permissionRequestPending !== true },
];

/* ------------------------------------------------------------------ */
/* QLt @5338413 —— 解析 + 门控 + answer                                 */
/* ------------------------------------------------------------------ */
export function QLt(e: string, t: QLtContext): CommandAnswer | undefined {
  if (!e.startsWith("/")) return;
  const { name: n, args: i } = Pse(e);
  let o: string | undefined;
  const r = nIn.find((a) => (o = a.names.find((l) => l === n || (a.ignoreCase === true && l === n.toLowerCase())), o !== undefined));
  if (r === undefined || o === undefined) return;
  if (r.argument === "bare" && i !== "") return;
  if (r.needsAdvertisedList === true && (t.advertised === undefined || t.advertisedIsKept)) return;
  if (r.applies !== undefined && !r.applies(t)) return;
  if (r.yieldsToAnyAdvertised === true ? hA(t.advertised, o) : pW(t.advertised, o)) return;
  return r.answer(i, t);
}

/* ------------------------------------------------------------------ */
/* NIt @5277091 / gp @5503320 —— 文案                                   */
/* ------------------------------------------------------------------ */
export const NIt = (e: string): string => `/${e} isn't available in this environment.`;

export function gp(e: "output" | "timeout" | "unexpected", t: string): string {
  switch (e) {
    case "output":
      return `Claude Code's reply was too large to confirm ${t}`;
    case "timeout":
      return `Claude Code took too long to confirm ${t}`;
    case "unexpected":
      return `Claude Code stopped unexpectedly before it could confirm ${t}`;
  }
}

/* ------------------------------------------------------------------ */
/* 复制栈（原 jLt/GEn/ZEn/qLt/YEn @5331900-5333400，qEn=20/KEn 文案）    */
/* ------------------------------------------------------------------ */
export const qEn = 20;
export const KEn = "Can't copy this response yet. Your plugins are still checking it. Try again in a moment.";

/** lLt/fEn @5331800 —— cc-memory 标签剥离（bW） */
const lLt = ["cc-memory", "cc_memory", "ccmemory", "CC-MEMORY", "CC_MEMORY", "CCMEMORY"];
const cLt = `(?:${lLt.join("|")})`;
const dLt = "[^>]{0,1024}";
const fEn = new RegExp(`</?${cLt}(?=[\\s/>])${dLt}>`, "g");

export function bW(e: string): string {
  return e.replace(fEn, "");
}

/** jLt —— 文本块拼接 + bW 消毒 */
export function jLt(e: Array<Record<string, unknown>>): string {
  return bW(
    e
      .flatMap((t) => (t.type === "text" && typeof t.text === "string" ? [t.text] : []))
      .join("\n\n"),
  );
}

export function yW(e: { content: Array<{ content: Record<string, unknown> }> }): string {
  return jLt(e.content.map((t) => t.content));
}

/** iLe @5331900 —— 可复制 assistant 行判定 */
export function iLe(e: unknown): boolean {
  const o = e as { type?: string; isSynthesizedByLoop?: boolean; isSynthetic?: boolean; parentToolUseId?: string; sdkParentToolUseId?: string; content?: Array<{ isPartial?: boolean }> } | undefined;
  return (
    o?.type === "assistant" &&
    o.isSynthesizedByLoop !== true &&
    o.isSynthetic !== true &&
    !o.parentToolUseId &&
    !o.sdkParentToolUseId &&
    !o.content?.some((t) => t.isPartial === true)
  );
}

/** nLe @5331936 —— engine 行 standing 感知取文 */
export function nLe(
  e: { rowStanding?: (kind: string, word: string) => string; rowAsShown?: (row: unknown) => Record<string, unknown> | undefined } | undefined,
  t: unknown,
): string | undefined | null {
  if (e !== undefined) {
    if (t === undefined) return e.rowStanding?.("AssistantMessage", "") === "free" ? undefined : null;
    const n = e.rowAsShown?.(t);
    return n === undefined ? null : yW(n as never);
  }
  return t !== undefined && t !== null ? yW(t as never) : undefined;
}

/** GEn —— 从消息尾取最近 qEn 条可复制文本（plugin 检查中 → null 占位） */
export function GEn(e: unknown[], t: Parameters<typeof nLe>[0] | undefined): Array<string | null | undefined> {
  const n: Array<string | null | undefined> = [];
  for (let i = e.length - 1; i >= 0 && n.length < qEn; i--) {
    const o = e[i];
    if (!iLe(o)) continue;
    const r = o !== undefined && (o as { content?: unknown }).content !== undefined ? nLe(t, o) : undefined;
    if (r !== "" && r !== undefined) n.push(r as string);
    else if ((t as { rowFromPlugins?: (row: unknown) => unknown } | undefined)?.rowFromPlugins?.(o) !== undefined) n.push(undefined);
  }
  return n;
}

/** ZEn —— /copy [N] → {text?, notice} */
export function ZEn(
  e: string,
  t: unknown[],
  n: Parameters<typeof nLe>[0] | undefined,
): { text?: string; notice: string } {
  const i = GEn(t, n);
  if (i.length === 0) return { notice: "No assistant message to copy" };
  let o = 0;
  const r = e.trim();
  if (r) {
    const l = Number(r);
    if (!Number.isInteger(l) || l < 1) return { notice: `Usage: /copy [N] where N is 1 (latest), 2, 3, … Got: ${r}` };
    if (l > i.length) return { notice: `Only ${i.length} assistant ${i.length === 1 ? "message" : "messages"} available to copy` };
    o = l - 1;
  }
  const s = i[o];
  if (s === undefined) return { notice: "No assistant message to copy" };
  if (s === null) return { notice: KEn };
  const a = s.split("\n").length;
  return { text: s, notice: `Copied to clipboard (${s.length} characters, ${a} ${a === 1 ? "line" : "lines"})` };
}
