/**
 * McpDialog —— MCP 服务器管理对话框（原版 webview 逆向还原）。
 *
 * 原始符号：ODt @ index.pretty.js 行 284354-285067（全函数 ~713 行，JSX 1:1 全量翻译）。
 * 功能：MCP 服务器列表（按 scope 分组 + 子串过滤）、服务器详情/操作
 *       （重连/停用/启用/移除）、OAuth awaiting-auth UI（等待浏览器认证 +
 *       回调 URL 粘贴提交 + 重开认证页）、“添加服务器”表单挂载点。
 *
 * CSS 模块：Ee（IHCQeQ 哈希，54 类）—— var Ee @ index.pretty.js 行 278580-278636，
 *           styles.ts 未收录（抽取时遗漏），本文件顶部本地内联，原键名 + 哈希值 1:1。
 *           子组件 $ae 另用 X7 模块（searchContainer/searchInput_-FIyPw @284285），
 *           随占位注释记录。
 *
 * hooks 语义（行为证据）：B=useState  G=useRef  Z=useEffect  ut=useCallback
 *            At=useMemo  me=Fragment  m/k=createElement（此处已还原为字面 JSX）
 *
 * 状态字段清单（标识符保持原样，初值与源码一致）：
 *   r/s       服务器列表 McpServerInfo[]（useState []）
 *   a/l       列表加载中（useState true）
 *   c/d       重试中（useState false）
 *   u/h       当前选中服务器名（useState initialServer ?? null）
 *   p/f       进行中的操作 { server, action }（useState null）
 *   g/y       操作失败文案（useState null）
 *   b/_       操作成功提示（useState null）
 *   x/w       工具列表展开（useState false）
 *   C/S       列表加载失败文案（useState null）
 *   E/I       等待 OAuth 完成的服务器名（useState null）
 *   L/R       认证页 URL（可重开）（useState null）
 *   D/V       OAuth 回调 URL 输入框内容（useState ""）
 *   q/F       认证页是否 Web UI（useState false）
 *   z/oe      “添加服务器”表单展开（useState false）
 *   te/pe     添加表单 busy（由 MDt.onBusyChange 上报；关闭对话框时源码不重置）
 *   X/O       正在移除服务器（useState false）
 *   Q/de      过滤词（useState ""）
 *   We        operations 的 ref 镜像（渲染期同步 We.current = n）
 *   Ue/Be/De  getMcpServers 竞态序号 ref：发起 / 已完成 / 重试基准
 *   U         useMemo：按 scope 分组、组内按名排序（PDt 顺序优先，未知 scope 追加）
 *   Tn        按过滤词 Q 过滤后的分组列表（aAn）
 * 回调清单：
 *   tt 刷新列表（竞态守卫，依赖 [E]）  at 清除 g/b 消息  je 选中服务器
 *   mt 重连  wt 停用  Ot 启用  Cn 发起 OAuth 认证  si 检查连接
 *   yi 清除认证  $n 移除服务器  ji Retry（焦点归还对话框 + 强制刷新）
 *   io 添加表单提交回调
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HostContext } from "./MessageRow";
import {
  Dialog, // tr @272172 —— 通用对话框外壳（占位）
  McpActionLink, // aa @266002 —— 锚点动作链接（占位）
  McpExternalLink, // Ch @266013 —— 外部文档链接（占位）
  McpAddServerForm, // MDt @284017 —— 添加 MCP 服务器表单（占位）
  McpRemoveControl, // yDt @282970 —— 移除服务器两段式确认控件（占位）
  McpServerFilterInput, // $ae @284289 —— 服务器过滤输入框（占位）
} from "./placeholders";

/* ════════════════════════════════════════════════════════════════════
 * 类型（宽松 interface，TODO: 按真实 wire 类型继续收窄）
 * ════════════════════════════════════════════════════════════════════ */

/** 服务器连接状态的已知取值（WW/UW 的 switch 覆盖集） */
export type McpServerStatus =
  | "connected"
  | "failed"
  | "needs-auth"
  | "pending"
  | "disabled";

export interface McpToolInfo {
  name: string;
  annotations?: {
    readOnly?: boolean;
    destructive?: boolean;
    [k: string]: unknown;
  };
  [k: string]: unknown;
}

export interface McpServerInfo {
  name: string;
  /** 已知取值见 McpServerStatus；保持 string 以容忍未知状态（Ee[status] || "" 回退） */
  status: string;
  scope?: string;
  config?: { type?: string; [k: string]: unknown };
  error?: string;
  tools?: McpToolInfo[];
  [k: string]: unknown;
}

/** f 状态（p/f useState）的字段 */
export type McpPendingAction =
  | "reconnect"
  | "disable"
  | "enable"
  | "authenticate"
  | "clearAuth"
  | "remove";

export interface McpDialogOperations {
  getMcpServers: () => Promise<{
    mcpServers?: McpServerInfo[];
    error?: string;
    [k: string]: unknown;
  }>;
  reconnectMcpServer: (name: string) => Promise<unknown>;
  setMcpServerEnabled: (name: string, enabled: boolean) => Promise<unknown>;
  authenticateMcpServer: (name: string) => Promise<{
    requiresUserAction?: boolean;
    authUrl?: string | null;
    isWebUI?: boolean;
    [k: string]: unknown;
  }>;
  clearMcpServerAuth: (name: string) => Promise<unknown>;
  removeMcpServer: (name: string, scope: string) => Promise<unknown>;
  addMcpServer: (name: string, scope: string, config: unknown) => Promise<unknown>;
  submitMcpOAuthCallbackUrl: (name: string, callbackUrl: string) => Promise<unknown>;
  [k: string]: unknown;
}

export interface McpDialogProps {
  isOpen: boolean;
  context: HostContext;
  /**
   * 类型放宽 for ChatArea wiring：ChatArea 的 session.getMcpServers 等返回
   * Promise<unknown>，无法直接满足各方法的精确返回值；此处放宽为 unknown，
   * 组件入口再窄化回 McpDialogOperations（仅类型层，运行时逻辑不变）。
   */
  operations: unknown;
  onClose: () => void;
  /** 详情视图初始打开的服务器名（源码：o ?? null） */
  initialServer?: string | null;
  /** 有意添加:初始打开时是否直接进入 JSON 手动配置模式(对齐 Trae CN 图 1) */
  initialJsonMode?: boolean;
  // TODO: 其余 props 待按调用方补充
  [k: string]: unknown;
}

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联：var Ee @278580（IHCQeQ，54 类，styles.ts 未收录）
 * ════════════════════════════════════════════════════════════════════ */
const Ee = {
  successMessage: "successMessage_IHCQeQ",
  errorMessage: "errorMessage_IHCQeQ",
  retryLink: "retryLink_IHCQeQ",
  loadingText: "loadingText_IHCQeQ",
  emptyState: "emptyState_IHCQeQ",
  hint: "hint_IHCQeQ",
  serverList: "serverList_IHCQeQ",
  serverItem: "serverItem_IHCQeQ",
  disabled: "disabled_IHCQeQ",
  serverName: "serverName_IHCQeQ",
  statusBadge: "statusBadge_IHCQeQ",
  statusIcon: "statusIcon_IHCQeQ",
  connected: "connected_IHCQeQ",
  failed: "failed_IHCQeQ",
  "needs-auth": "needs-auth_IHCQeQ",
  pending: "pending_IHCQeQ",
  serverDetail: "serverDetail_IHCQeQ",
  backButton: "backButton_IHCQeQ",
  detailHeader: "detailHeader_IHCQeQ",
  detailTitle: "detailTitle_IHCQeQ",
  awaitingAuth: "awaitingAuth_IHCQeQ",
  detailActions: "detailActions_IHCQeQ",
  authWaitingText: "authWaitingText_IHCQeQ",
  callbackUrlSection: "callbackUrlSection_IHCQeQ",
  callbackUrlLabel: "callbackUrlLabel_IHCQeQ",
  callbackUrlInputRow: "callbackUrlInputRow_IHCQeQ",
  callbackUrlInput: "callbackUrlInput_IHCQeQ",
  callbackUrlSubmit: "callbackUrlSubmit_IHCQeQ",
  actionButton: "actionButton_IHCQeQ",
  primaryButton: "primaryButton_IHCQeQ",
  dangerButton: "dangerButton_IHCQeQ",
  scopeHeading: "scopeHeading_IHCQeQ",
  viewToolsLink: "viewToolsLink_IHCQeQ",
  toolsList: "toolsList_IHCQeQ",
  toolItem: "toolItem_IHCQeQ",
  toolName: "toolName_IHCQeQ",
  toolAnnotation: "toolAnnotation_IHCQeQ",
  destructive: "destructive_IHCQeQ",
  footer: "footer_IHCQeQ",
  link: "link_IHCQeQ",
  formTitle: "formTitle_IHCQeQ",
  formField: "formField_IHCQeQ",
  formLabel: "formLabel_IHCQeQ",
  formInput: "formInput_IHCQeQ",
  formTextarea: "formTextarea_IHCQeQ",
  optionGroup: "optionGroup_IHCQeQ",
  scopeOption: "scopeOption_IHCQeQ",
  scopeOptionSelected: "scopeOptionSelected_IHCQeQ",
  scopeOptionText: "scopeOptionText_IHCQeQ",
  scopeOptionLabel: "scopeOptionLabel_IHCQeQ",
  scopeOptionDescription: "scopeOptionDescription_IHCQeQ",
  scopeWarning: "scopeWarning_IHCQeQ",
  formActions: "formActions_IHCQeQ",
  confirmRemoveRow: "confirmRemoveRow_IHCQeQ",
  confirmRemoveText: "confirmRemoveText_IHCQeQ",
};

/* ════════════════════════════════════════════════════════════════════
 * 模块级辅助（原符号与行号，逻辑 1:1）
 * ════════════════════════════════════════════════════════════════════ */

// PDt @284311 —— scope 分组展示顺序
const PDt = ["project", "local", "user", "claudeai", "managed", "enterprise"];

// rAn @284312 —— scope → 展示标签
function rAn(e: string): string {
  switch (e) {
    case "project":
      return "Project";
    case "local":
      return "Local";
    case "user":
      return "User";
    case "claudeai":
      return "claude.ai";
    case "managed":
      return "Managed";
    case "enterprise":
      return "Enterprise";
    default:
      return e;
  }
}

// sAn @284330 —— 列表刷新后所选服务器已不存在 → 清除选中/awaiting-auth
function sAn(e: boolean, t: string | null, n: McpServerInfo[]): boolean {
  return !e && t !== null && n.length > 0 && !n.some((i) => i.name === t);
}

// qW @283977 —— 大小写不敏感子串匹配（空查询匹配全部）
function qW(e: string, ...t: string[]): boolean {
  const n = e.trim().toLowerCase();
  if (n.length === 0) return true;
  return t.some((i) => i?.toLowerCase().includes(n) ?? false);
}

// aAn @284333 —— 按过滤词过滤分组后的服务器
function aAn(
  e: [string, McpServerInfo[]][],
  t: string,
): [string, McpServerInfo[]][] {
  const n: [string, McpServerInfo[]][] = [];
  for (const [i, o] of e) {
    const r = o.filter((s) => qW(t, Lt(s.name)));
    if (r.length > 0) n.push([i, r]);
  }
  return n;
}

// sTe @284341 —— 支持 OAuth 的传输类型（sse/http/claudeai-proxy）
function sTe(e: McpServerInfo): boolean {
  const t = e.config?.type;
  return t === "sse" || t === "http" || t === "claudeai-proxy";
}

// KWt @178733 —— bidi 控制字符（Lt 的替换目标）
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

// Lt @178734 —— 文本清洗：bidi 控制字符转义为 \uXXXX
// （原实现经 Ay @178750 递归处理任意 JSON；本组件仅传 string，等价收窄）
function Lt(e: string): string {
  return e.replace(
    KWt,
    (n) => `\\u${n.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
  );
}

// lAn @284345 —— 服务器错误单行化：剥 <tag>、取首行、截断 200 字符
function lAn(e: string): string {
  let t = Lt(e);
  let n = "";
  while (n !== t) {
    n = t;
    t = t.replace(/<[^>]+>/g, "");
  }
  const i = t.split("\n")[0] ?? t;
  return i.length > 200 ? i.slice(0, 200) + "…" : i;
}

// wRn @282281 —— 状态 → 图标字符
const wRn = {
  connected: "✓",
  failed: "✗",
  "needs-auth": "⚠",
  pending: "◐",
  disabled: "○",
};

// UW @282304 —— 状态图标（未知状态回退 "?"）
function UW(e: string): string {
  return (wRn as Record<string, string | undefined>)[e] ?? "?";
}

// WW @282288 —— 状态 → 文案
function WW(e: string): string {
  switch (e) {
    case "connected":
      return "Connected";
    case "failed":
      return "Failed";
    case "needs-auth":
      return "Needs Auth";
    case "pending":
      return "Connecting…";
    case "disabled":
      return "Disabled";
    default:
      return e;
  }
}

// 源码内联表达式 Ee[pt.status] || "" —— Ee 无字符串索引签名，包一层 Record 取值
function statusBadgeClass(status: string): string {
  return (Ee as Record<string, string | undefined>)[status] || "";
}

/** 有意添加:记录当前页面会话内已从配置文件移除但 CLI 内存尚有残留的服务器 key (`${scope}:${name}`) */
const sessionRemovedMcpKeys = new Set<string>();

/* ════════════════════════════════════════════════════════════════════
 * ODt → McpDialog
 * ════════════════════════════════════════════════════════════════════ */
export function McpDialog({
  isOpen: e,
  context: t,
  operations: nUnknown,
  onClose: i,
  initialServer: o,
  initialJsonMode = false,
}: McpDialogProps) {
  // 类型放宽 for ChatArea wiring：operations 窄化回精确形状（仅类型断言，运行时逻辑不变）
  const n = nUnknown as McpDialogOperations;
  const [r, s] = useState<McpServerInfo[]>([]); // 服务器列表
  const [a, l] = useState(true); // 列表加载中
  const [c, d] = useState(false); // 重试中
  const [u, h] = useState<string | null>(o ?? null); // 选中服务器名
  const [p, f] = useState<{ server: string; action: McpPendingAction } | null>(
    null,
  ); // 进行中的操作
  const [g, y] = useState<string | null>(null); // 操作失败文案
  const [b, _] = useState<string | null>(null); // 操作成功提示
  const [x, w] = useState(false); // 工具列表展开
  const [C, S] = useState<string | null>(null); // 列表加载失败文案
  const [E, I] = useState<string | null>(null); // 等待 OAuth 完成的服务器名
  const [L, R] = useState<string | null>(null); // 认证页 URL
  const [D, V] = useState(""); // 回调 URL 输入框
  const [q, F] = useState(false); // 认证页是否 Web UI
  const [z, oe] = useState(initialJsonMode); // “添加服务器”表单展开
  const [addServerJsonMode, setAddServerJsonMode] = useState(initialJsonMode);
  const [te, pe] = useState(false); // 添加表单 busy（MDt.onBusyChange 上报）
  const [X, O] = useState(false); // 正在移除服务器
  const [Q, de] = useState(""); // 过滤词
  const [removedTick, setRemovedTick] = useState(0); // 触发已移除集合刷新

  useEffect(() => {
    if (initialJsonMode) {
      oe(true);
      setAddServerJsonMode(true);
    }
  }, [initialJsonMode]);

  useEffect(() => {
    if (o) {
      h(o);
      oe(false);
    }
  }, [o]);

  // U —— 按 scope 分组 + 组内按名排序（PDt 顺序优先，未知 scope 追加在后）
  const U = useMemo<[string, McpServerInfo[]][]>(() => {
    const yt = new Map<string, McpServerInfo[]>();
    for (const pt of r) {
      const Xt = pt.scope ?? "other";
      if (sessionRemovedMcpKeys.has(`${Xt}:${pt.name}`)) continue;
      const Rn = yt.get(Xt);
      if (Rn) Rn.push(pt);
      else yt.set(Xt, [pt]);
    }
    for (const pt of yt.values())
      pt.sort((Xt, Rn) => Xt.name.localeCompare(Rn.name));
    const we: [string, McpServerInfo[]][] = [];
    for (const pt of PDt) {
      const Xt = yt.get(pt);
      if (Xt) we.push([pt, Xt]);
    }
    for (const [pt, Xt] of yt) if (!PDt.includes(pt)) we.push([pt, Xt]);
    return we;
  }, [r, removedTick]);

  // We —— operations 的 ref 镜像（渲染期同步，回调内读 We.current）
  const We = useRef<McpDialogOperations>(n);
  We.current = n;
  // Ue/Be/De —— getMcpServers 竞态序号：发起 / 已完成 / 重试基准
  const Ue = useRef(0);
  const Be = useRef(0);
  const De = useRef(0);

  // tt —— 刷新服务器列表（带竞态守卫；轮询与手动重试共用）
  const tt = useCallback(async () => {
    const yt = ++Ue.current;
    try {
      const we = await We.current.getMcpServers();
      if (yt < Be.current) return;
      Be.current = yt;
      if (!we.mcpServers) {
        S(we.error || "Failed to load MCP servers");
        return;
      }
      S(null);
      d(false);
      s(we.mcpServers.filter((pt) => pt.config));
      // awaiting-auth 的服务器一旦连上即退出等待态
      if (E) {
        const pt = we.mcpServers.find((Xt) => Xt.name === E);
        if (pt && pt.status === "connected") I(null);
      }
    } catch (we) {
      if (yt > Be.current) {
        Be.current = yt;
        S(
          we instanceof Error && we.message
            ? we.message
            : "Failed to load MCP servers",
        );
      }
    } finally {
      if (yt === Be.current) {
        l(false);
        if (yt >= De.current) d(false); // 手动重试期间不提前熄灭“Retrying…”
      }
    }
  }, [E]);

  // —— 效果：开关复位 / awaiting-auth 轮询（2s） / 选中服务器被删后清除 ——
  useEffect(() => {
    if (!e) {
      // 关闭对话框：复位全部状态（源码不复位 te/pe）
      s([]);
      l(true);
      h(null);
      y(null);
      _(null);
      w(false);
      S(null);
      d(false);
      I(null);
      oe(false);
      setAddServerJsonMode(initialJsonMode);
      O(false);
      de("");
      return;
    }
    tt();
  }, [e, tt, initialJsonMode]);
  useEffect(() => {
    if (!E) return;
    const yt = setInterval(tt, 2000); // awaiting-auth 期间每 2 秒检查连接
    return () => clearInterval(yt);
  }, [E, tt]);
  useEffect(() => {
    if (sAn(a, u, r)) {
      h(null);
      I(null);
    }
  }, [a, r, u]);

  // at —— 清除成功/失败提示
  const at = useCallback(() => {
    y(null);
    _(null);
  }, []);

  // je —— 选中服务器，进入详情视图
  const je = (yt: string) => {
    at();
    h(yt);
    w(false);
  };

  // mt —— 重连
  const mt = useCallback(
    async (yt: string) => {
      at();
      f({ server: yt, action: "reconnect" });
      try {
        await n.reconnectMcpServer(yt);
        _(`Reconnected to ${yt}`);
      } catch (we) {
        y(we instanceof Error ? we.message : "Failed to reconnect");
      } finally {
        f(null);
        await tt();
      }
    },
    [n, tt, at],
  );

  // wt —— 停用
  const wt = useCallback(
    async (yt: string) => {
      at();
      f({ server: yt, action: "disable" });
      try {
        await n.setMcpServerEnabled(yt, false);
        _(`Disabled ${yt}`);
        h(null);
        I(null);
      } catch (we) {
        y(we instanceof Error ? we.message : "Failed to disable server");
      } finally {
        f(null);
        await tt();
      }
    },
    [n, tt, at],
  );

  // Ot —— 启用
  const Ot = useCallback(
    async (yt: string) => {
      at();
      f({ server: yt, action: "enable" });
      try {
        await n.setMcpServerEnabled(yt, true);
        _(`Enabled ${yt}`);
      } catch (we) {
        y(we instanceof Error ? we.message : "Failed to enable server");
      } finally {
        f(null);
        await tt();
      }
    },
    [n, tt, at],
  );

  // Cn —— 发起 OAuth 认证：需要用户介入时进入 awaiting-auth 等待态，
  //       否则直接打开认证页并提示成功
  const Cn = useCallback(
    async (yt: string) => {
      at();
      f({ server: yt, action: "authenticate" });
      try {
        const we = await n.authenticateMcpServer(yt);
        if (we.requiresUserAction) {
          I(yt);
          R(we.authUrl ?? null);
          F(we.isWebUI ?? false);
        } else if (we.authUrl) t.openURL(we.authUrl);
        if (!we.requiresUserAction) {
          _("Authenticated successfully");
          await tt();
        }
      } catch (we) {
        y(we instanceof Error ? we.message : "Authentication failed");
      } finally {
        f(null);
      }
    },
    [n, t, tt, at],
  );

  // si —— awaiting-auth 等待态中的“检查连接”（触发一次重连 + 刷新）
  const si = useCallback(
    async (yt: string) => {
      I(null);
      at();
      f({ server: yt, action: "reconnect" });
      try {
        await n.reconnectMcpServer(yt);
        _(`Reconnected to ${yt}`);
      } catch (we) {
        y(we instanceof Error ? we.message : "Failed to reconnect");
      } finally {
        f(null);
        await tt();
      }
    },
    [n, tt, at],
  );

  // yi —— 清除已保存的 OAuth 凭据
  const yi = useCallback(
    async (yt: string) => {
      at();
      f({ server: yt, action: "clearAuth" });
      try {
        await n.clearMcpServerAuth(yt);
        _(`Cleared authentication for ${yt}`);
      } catch (we) {
        y(we instanceof Error ? we.message : "Failed to clear authentication");
      } finally {
        f(null);
        await tt();
      }
    },
    [n, tt, at],
  );

  // $n —— 移除服务器（O 置真期间禁止 Esc 关闭对话框）
  const $n = useCallback(
    async (yt: string, we: string) => {
      at();
      f({ server: yt, action: "remove" });
      O(true);
      try {
        await n.removeMcpServer(yt, we);
        sessionRemovedMcpKeys.add(`${we}:${yt}`);
        setRemovedTick((k) => k + 1);
        _(
          `已从 ${we} 配置中移除 ${yt}（当前运行中的会话将在新建对话或重载窗口后彻底断开）。`,
        );
        h(null);
        I(null);
      } catch (pt) {
        const msg = pt instanceof Error ? pt.message : "Failed to remove server";
        if (msg.includes("No MCP server named")) {
          // 配置文件中已不存在（上次移除已生效，当前为运行中会话的内存残留），从列表隐藏并告知用户
          sessionRemovedMcpKeys.add(`${we}:${yt}`);
          setRemovedTick((k) => k + 1);
          _(
            `${yt} 已从 ${we} 配置文件移除（当前仅为此会话内存残留），新建对话或重载窗口后将彻底清除。`,
          );
          h(null);
          I(null);
        } else {
          y(msg);
        }
      } finally {
        f(null);
        O(false);
        await tt();
      }
    },
    [n, tt, at],
  );

  // ji —— Retry：焦点归还对话框（避免落在失效链接上）并强制刷新
  const ji = useCallback(() => {
    const yt = document.activeElement;
    if (yt instanceof HTMLElement && yt.tagName === "A")
      (yt.closest('[role="dialog"]') as HTMLElement | null)?.focus();
    d(true);
    De.current = Ue.current + 1;
    tt();
  }, [tt]);

  // io —— 添加服务器表单提交回调
  const io = useCallback(
    async (yt: string, we: string, pt: unknown) => {
      await n.addMcpServer(yt, we, pt);
      sessionRemovedMcpKeys.delete(`${we}:${yt}`);
      setRemovedTick((k) => k + 1);
      _(`Added ${yt} to ${we} config. It will be available in new sessions.`);
      oe(false);
      tt();
    },
    [n, tt],
  );

  if (!e) return null;

  // Re —— 选中服务器对象（const 以便 TS 在整个详情分支内保持非空收窄）
  const Re = r.find((yt) => yt.name === u);
  const Tn = aAn(U, Q); // 过滤后的分组列表
  function ei() {
    // 表单提交中/移除中不允许 Esc 关闭
    if (!te && !X) i();
  }
  const pi = U.length === 0 && !C;

  // Pn —— 成功/失败提示条（多个分支复用）
  const Pn = (
    <>
      {b && <div className={Ee.successMessage}>{Lt(b)}</div>}
      {g && <div className={Ee.errorMessage}>{Lt(g)}</div>}
    </>
  );

  return (
    <Dialog
      title={z && addServerJsonMode ? "手动配置" : "MCP servers"}
      onClose={ei}
      maxWidth={z && addServerJsonMode ? 680 : 540}
    >
      {a && <div className={Ee.loadingText}>Loading MCP servers…</div>}
      {c && !z && <div className={Ee.loadingText}>Retrying…</div>}

      {/* 空态：无任何服务器且无加载错误 */}
      {!a && !c && !z && pi && (
        <div className={Ee.emptyState}>
          {Pn}
          <p>No MCP servers configured.</p>
          <button
            className={Ee.actionButton}
            onClick={() => {
              at();
              oe(true);
            }}
          >
            Add server
          </button>
        </div>
      )}
      {/* 列表加载失败（重试链接点击后焦点归还对话框） */}
      {C && !z && !c && (
        <div className={Ee.errorMessage}>
          Failed to load servers: {Lt(C)}
          <br />
          <McpActionLink className={Ee.retryLink} onAction={ji}>
            Retry
          </McpActionLink>
        </div>
      )}
      {C && !z && !Re && r.length === 0 && (
        <>
          {Pn}
          <button
            className={Ee.actionButton}
            onClick={() => {
              at();
              oe(true);
            }}
          >
            Add server
          </button>
        </>
      )}
      {!a && !z && U.length > 0 && !u && Pn}
      {!a && !z && U.length > 0 && !u && (
        <McpServerFilterInput
          value={Q}
          onChange={de}
          placeholder="Filter servers…"
          autoFocus={true}
        />
      )}
      {/* 过滤无匹配（仅列表非空时显示，避免与空态文案同时出现） */}
      {!a && !z && U.length > 0 && !u && Tn.length === 0 && (
        <div className={Ee.emptyState}>
          <p>No matching servers.</p>
        </div>
      )}
      {/* 服务器列表：按 scope 分组，组内条目可点击进入详情 */}
      {!a && !z && Tn.length > 0 && !u && (
        <div className={Ee.serverList}>
          {Tn.map(([yt, we]) => (
            <div key={yt}>
              <div className={Ee.scopeHeading}>
                {Lt(rAn(yt))} ({we.length})
              </div>
              {we.map((pt) => (
                <div
                  key={pt.name}
                  className={`${Ee.serverItem} ${pt.status === "disabled" ? Ee.disabled : ""}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => je(pt.name)}
                  onKeyDown={(Xt) => {
                    if (Xt.key === "Enter" || Xt.key === " ") {
                      Xt.preventDefault();
                      if (!Xt.repeat) je(pt.name);
                    }
                  }}
                >
                  <span className={Ee.serverName}>{Lt(pt.name)}</span>{" "}
                  <span
                    className={`${Ee.statusBadge} ${statusBadgeClass(pt.status)}`}
                  >
                    <span className={Ee.statusIcon} aria-hidden="true">
                      {UW(pt.status)}
                    </span>
                    {Lt(WW(pt.status))}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {!a && !z && U.length > 0 && !u && (
        <div style={{ display: "flex", gap: "8px", marginTop: "12px", alignItems: "center" }}>
          <button
            className={Ee.actionButton}
            onClick={() => {
              at();
              setAddServerJsonMode(false);
              oe(true);
            }}
          >
            Add server
          </button>
          <button
            className={`${Ee.actionButton} ${Ee.primaryButton}`}
            onClick={() => {
              at();
              setAddServerJsonMode(true);
              oe(true);
            }}
            style={{ fontWeight: 500 }}
          >
            📋 手动配置 (JSON)
          </button>
        </div>
      )}
      {/* 添加服务器表单（te 由 onBusyChange 上报，提交中禁止关闭） */}
      {!a && z && (
        <McpAddServerForm
          onSubmit={io}
          onBack={() => oe(false)}
          onBusyChange={pe}
          initialJsonMode={addServerJsonMode}
        />
      )}
      {/* 服务器详情视图 */}
      {!a && !z && u && Re && (
        <div className={Ee.serverDetail}>
          <button
            className={Ee.backButton}
            autoFocus={true}
            onKeyDown={(yt) => {
              // 按住 Enter/空格 的 repeat 事件不触发返回
              if (yt.repeat && (yt.key === "Enter" || yt.key === " "))
                yt.preventDefault();
            }}
            onClick={() => {
              at();
              h(null);
              I(null);
            }}
          >
            ← Back to list
          </button>
          {Pn}
          {!g && Re.error && (
            <div className={Ee.errorMessage}>{lAn(Re.error)}</div>
          )}
          <div className={Ee.detailHeader}>
            <h3 className={Ee.detailTitle}>{Lt(Re.name)}</h3>
            <span className={`${Ee.statusBadge} ${statusBadgeClass(Re.status)}`}>
              <span className={Ee.statusIcon} aria-hidden="true">
                {UW(Re.status)}
              </span>
              {Lt(WW(Re.status))}
            </span>
          </div>
          {/* 按状态渲染操作按钮 */}
          <div className={Ee.detailActions}>
            {Re.status === "connected" && (
              <>
                <button
                  className={Ee.actionButton}
                  onClick={() => mt(Re.name)}
                  disabled={p?.server === Re.name}
                >
                  {p?.server === Re.name && p?.action === "reconnect"
                    ? "Reconnecting…"
                    : "Reconnect"}
                </button>
                {/* OAuth 型传输才可清除已保存凭据；claudeai-proxy 不适用 */}
                {sTe(Re) && Re.config?.type !== "claudeai-proxy" && (
                  <button
                    className={`${Ee.actionButton} ${Ee.dangerButton}`}
                    onClick={() => yi(Re.name)}
                    disabled={p !== null}
                  >
                    {p?.server === Re.name && p?.action === "clearAuth"
                      ? "Clearing…"
                      : "Clear authentication"}
                  </button>
                )}
                <button
                  className={Ee.actionButton}
                  onClick={() => wt(Re.name)}
                  disabled={p?.server === Re.name}
                >
                  {p?.server === Re.name && p?.action === "disable"
                    ? "Disabling…"
                    : "Disable"}
                </button>
              </>
            )}
            {Re.status === "needs-auth" && E !== Re.name && (
              <>
                {sTe(Re) && (
                  <button
                    className={`${Ee.actionButton} ${Ee.primaryButton}`}
                    onClick={() => Cn(Re.name)}
                    disabled={p !== null}
                  >
                    {p?.server === Re.name && p?.action === "authenticate"
                      ? "Authenticating…"
                      : "Authenticate"}
                  </button>
                )}
                {/* claudeai-proxy 无独立认证页，改为直接探测连接 */}
                {Re.config?.type === "claudeai-proxy" && (
                  <button
                    className={Ee.actionButton}
                    onClick={() => mt(Re.name)}
                    disabled={p !== null}
                  >
                    {p?.server === Re.name && p?.action === "reconnect"
                      ? "Reconnecting…"
                      : "Check connection"}
                  </button>
                )}
                <button
                  className={Ee.actionButton}
                  onClick={() => wt(Re.name)}
                  disabled={p?.server === Re.name}
                >
                  {p?.server === Re.name && p?.action === "disable"
                    ? "Disabling…"
                    : "Disable"}
                </button>
              </>
            )}
            {Re.status === "failed" && E !== Re.name && (
              <>
                {sTe(Re) && (
                  <button
                    className={`${Ee.actionButton} ${Ee.primaryButton}`}
                    onClick={() => Cn(Re.name)}
                    disabled={p !== null}
                  >
                    {p?.server === Re.name && p?.action === "authenticate"
                      ? "Authenticating…"
                      : "Authenticate"}
                  </button>
                )}
                <button
                  className={Ee.actionButton}
                  onClick={() => mt(Re.name)}
                  disabled={p?.server === Re.name}
                >
                  {p?.server === Re.name && p?.action === "reconnect"
                    ? "Reconnecting…"
                    : "Reconnect"}
                </button>
                <button
                  className={Ee.actionButton}
                  onClick={() => wt(Re.name)}
                  disabled={p?.server === Re.name}
                >
                  {p?.server === Re.name && p?.action === "disable"
                    ? "Disabling…"
                    : "Disable"}
                </button>
              </>
            )}
            {Re.status === "disabled" && (
              <button
                className={`${Ee.actionButton} ${Ee.primaryButton}`}
                onClick={() => Ot(Re.name)}
                disabled={p?.server === Re.name}
              >
                {p?.server === Re.name && p?.action === "enable"
                  ? "Enabling…"
                  : "Enable"}
              </button>
            )}
            {/* 移除控件（两段式确认，yDt 内部按 scope 决定是否渲染） */}
            <McpRemoveControl
              key={Re.name}
              serverName={Re.name as string}
              scope={Re.scope}
              disabled={p !== null}
              removing={p?.server === Re.name && p?.action === "remove"}
              onRemove={(yt: string, we: string) => void $n(yt, we)}
            />
          </div>
          {/* OAuth awaiting-auth 等待态 UI */}
          {E === Re.name && Re.status !== "connected" && (
            <div className={Ee.awaitingAuth}>
              <span className={Ee.authWaitingText}>
                Completing authentication in browser…
              </span>
              <button
                className={Ee.actionButton}
                onClick={() => si(Re.name)}
              >
                Check connection
              </button>
              {/* Web UI 认证：回调可能失败，提供粘贴回调 URL 的兜底入口 */}
              {q && (
                <div className={Ee.callbackUrlSection}>
                  <span className={Ee.authWaitingText}>
                    <strong>
                      If the redirect page shows a connection error, paste the
                      URL from your browser's address bar:
                    </strong>
                  </span>
                  <div className={Ee.callbackUrlInputRow}>
                    <input
                      type="text"
                      className={Ee.callbackUrlInput}
                      placeholder="http://localhost:.../callback?code=...&state=..."
                      value={D}
                      onChange={(yt) => V(yt.target.value)}
                      onKeyDown={async (yt) => {
                        if (yt.key === "Enter" && D.trim())
                          try {
                            await n.submitMcpOAuthCallbackUrl(
                              Re.name,
                              D.trim(),
                            );
                            V("");
                            si(Re.name);
                          } catch (we) {
                            y(
                              we instanceof Error
                                ? we.message
                                : "Failed to submit callback URL",
                            );
                          }
                      }}
                    />
                    <button
                      className={Ee.callbackUrlSubmit}
                      onClick={async () => {
                        if (!D.trim()) return;
                        try {
                          await n.submitMcpOAuthCallbackUrl(Re.name, D.trim());
                          V("");
                          si(Re.name);
                        } catch (yt) {
                          y(
                            yt instanceof Error
                              ? yt.message
                              : "Failed to submit callback URL",
                          );
                        }
                      }}
                    >
                      Submit
                    </button>
                  </div>
                  {L && (
                    <span className={Ee.callbackUrlLabel}>
                      <McpActionLink
                        className={Ee.link}
                        onAction={() => t.openURL(L)}
                      >
                        Re-open authentication page
                      </McpActionLink>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
          {/* 工具列表折叠/展开 */}
          {Re.status === "connected" && Re.tools && Re.tools.length > 0 && !x && (
            <button
              className={Ee.viewToolsLink}
              onClick={() => w(true)}
            >
              View tools ({Re.tools.length}) ▾
            </button>
          )}
          {x && Re.tools && (
            <div className={Ee.toolsList}>
              <button
                className={Ee.viewToolsLink}
                onClick={() => w(false)}
              >
                Hide tools ▴
              </button>
              {Re.tools.map((yt) => (
                <div key={yt.name} className={Ee.toolItem}>
                  <span className={Ee.toolName}>{Lt(yt.name)}</span>
                  {yt.annotations?.readOnly && (
                    <span className={Ee.toolAnnotation}>read-only</span>
                  )}
                  {yt.annotations?.destructive && (
                    <span className={`${Ee.toolAnnotation} ${Ee.destructive}`}>
                      destructive
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {/* 页脚文档链接 */}
      <div className={Ee.footer}>
        <McpExternalLink
          href="https://code.claude.com/docs/en/mcp"
          className={Ee.link}
          openURL={t.openURL}
        >
          Learn more about MCP
        </McpExternalLink>
      </div>
    </Dialog>
  );
}
