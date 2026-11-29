/**
 * McpAddServerForm —— 添加 MCP 服务器表单(1:1 转写)。
 *
 * 原版符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   MDt @284017-284284 —— 本组件主体(块尾 284284 的 Ae() 为 React 模块 init
 *     样板,全文 ~199 处,非组件语义,不转写)。
 *   pDt @282366-282373 —— 服务器名校验(返回错误文案或 null)。
 *   fDt @282374-282391 —— env 文本逐行解析(KEY=value,每行一条)。
 *   Fae @282392-282407 —— headers 文本逐行解析(Header-Name: value,每行一条)。
 *   Bae @282408-282416 —— args 文本按行拆分(trim 后滤空行)。
 *   KWt @178733 / Lt @178734-178742 / Ay @178750-178765 —— bidi 控制字符转义
 *     (McpDialog.tsx:255-268 有同体未导出本地副本;与并行转写产物可能重复,
 *     集成时去重)。
 *   nAn @283983-283999 —— transport 选项;iAn @284000-284016 —— scope 选项。
 *   Ee @278580-278636 —— MCP 对话框样式模块(IHCQeQ,55 键;styles.ts 未收录,
 *     McpDialog.tsx:137-192 有同体未导出内联副本,故一并转写,集成时去重)。
 *   B = useState(index.pretty.js:181-183, Og.current.useState);
 *   m/k = classic createElement(kkt @254959,m==k @254980-254981);
 *   me = Fragment(Yxn @254955/@254979)—— 均转写为字面 JSX。
 *
 * 原版引用点:284742 m(MDt, { onSubmit: io, onBack: () => oe(!1), onBusyChange: pe })
 *   —— McpDialog "添加服务器"视图(还原侧同构 McpDialog.tsx:749)。
 *   任务注 build@243320 在原压缩文件位于 Monaco inline-edit 逻辑区,与 MDt 无对应,
 *   以实际引用行 284742 为准(同 RepoMismatchDialog.tsx 对 build@241825 的处理)。
 *
 * props 语义(onSubmit 第 3 参 config 由表单构造):
 *   stdio   → { transport: "stdio", command, args, env }(args/env 为 string[])
 *   http/sse → { transport, url, headers }(headers 为 string[])
 *   scope: "local" | "user" | "project"(onSubmit 第 2 参)。
 * 逐字对齐说明:
 *   - 提交流程原样:名称校验 → 按 transport 校验并构造 config →
 *     清错误/置 busy/上报 onBusyChange(true) → await onSubmit →
 *     失败 setError(Error.message 或 "Failed to add server")→ finally 复位 busy。
 *   - 错误时不清表单不回调 onBack(原版无 onClose 调用),busy 复位由 finally 保证。
 *   - 选项按钮未选中时 className 模板串以空格结尾(scopeOption + " "),原样保留。
 *   - 无 <form> 元素,提交按钮无 type 属性(默认 submit 但无表单可提交),原样保留。
 *   - 状态字段映射(原 → 本):
 *     i/o→name/setName  r/s→transport/setTransport  a/l→scope/setScope
 *     c/d→command/setCommand  u/h→argsText/setArgsText  p/f→envText/setEnvText
 *     g/y→url/setUrl  b/_→headersText/setHeadersText  x/w→busy/setBusy
 *     C/S→error/setError  E→handleSubmit
 */

import { useState } from "react";
import type { ChangeEvent, ReactElement } from "react";

/* ════════════════════════════════════════════════════════════════════
 * 类型
 * ════════════════════════════════════════════════════════════════════ */

/** transport 选项取值(原 nAn value 集) */
export type McpAddServerTransport = "stdio" | "http" | "sse";

/** scope 选项取值(原 iAn value 集) */
export type McpAddServerScope = "local" | "user" | "project";

export interface McpTransportOption {
  value: McpAddServerTransport;
  label: string;
  description: string;
}

export interface McpScopeOption {
  value: McpAddServerScope;
  label: string;
  description: string;
}

/** 提交构造的服务器配置(原 R;stdio 与远程两分支的字面形状) */
export type McpAddServerConfig =
  | { transport: "stdio"; command: string; args: string[]; env: string[] }
  | { transport: "http" | "sse"; url: string; headers: string[] };

/** 原 fDt/Fae 的返回形状:{ ok:!1, error } | { ok:!0, values }(互斥字段,原样) */
export type LineListParseResult =
  | { ok: false; error: string }
  | { ok: true; values: string[] };

export interface McpAddServerFormProps {
  /** 原 e @284017 —— 提交回调;await 之,失败经 catch 落错误文案 */
  onSubmit: (
    name: string,
    scope: McpAddServerScope,
    config: McpAddServerConfig,
  ) => Promise<void> | void;
  /** 原 t @284017 —— "← Back to list" 按钮回调(busy 中禁用) */
  onBack: () => void;
  /** 原 n @284017 —— busy 状态上报(提交前 true,finally false) */
  onBusyChange: (busy: boolean) => void;
  /** 有意添加:是否直接以 Trae CN 风格 JSON 手动配置模式打开 */
  initialJsonMode?: boolean;
}

/* ════════════════════════════════════════════════════════════════════
 * 模块级辅助(原符号与行号,逻辑 1:1)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 KWt @178733 —— bidi 控制字符(Lt 的替换目标) */
const BIDI_CONTROL_PATTERN = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * 原 Ay @178750-178765 —— 对字符串/数组/对象树递归应用文本变换;
 *   keys 为 true 时键名也参与变换。非字符串标量原样返回。
 * 与并行转写产物可能重复,集成时去重
 */
export function mapStringsDeep(
  value: unknown,
  transform: (text: string) => string,
  keys = false,
): unknown {
  if (typeof value === "string") return transform(value);
  if (Array.isArray(value)) return value.map((item) => mapStringsDeep(item, transform, keys));
  if (value !== null && typeof value === "object") {
    const mapped: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value))
      Object.defineProperty(mapped, keys ? transform(key) : key, {
        value: mapStringsDeep(item, transform, keys),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    return mapped;
  }
  return value;
}

/**
 * 原 Lt @178734-178742 —— 文本清洗:bidi 控制字符转义为 \uXXXX。
 * 与并行转写产物可能重复,集成时去重
 */
export function sanitizeBidiControlChars(text: string): string {
  return mapStringsDeep(text, (part) =>
    part.replace(BIDI_CONTROL_PATTERN, (char) =>
      `\\u${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
    ),
  ) as string;
}

/** 原 pDt @282366-282373 —— 服务器名校验;返回错误文案或 null */
export function validateServerName(name: string): string | null {
  if (name === "") return "Server name is required.";
  if (/[^a-zA-Z0-9_-]/.test(name))
    return `Invalid name ${name}. Names can only contain letters, numbers, hyphens, and underscores.`;
  if (name === "claude-vscode")
    return "claude-vscode is reserved for the extension itself.";
  return null;
}

/** 原 fDt @282374-282391 —— env 文本逐行解析(KEY=value,每行一条,空行跳过) */
export function parseEnvLines(text: string): LineListParseResult {
  const values: string[] = [];
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]?.trim() ?? "";
    if (line === "") continue;
    const eq = line.indexOf("=");
    const key = eq >= 0 ? line.slice(0, eq).trim() : "";
    if (key === "")
      return { ok: false, error: `Environment variables must be KEY=value (line ${index + 1}).` };
    values.push(`${key}=${line.slice(eq + 1).trim()}`);
  }
  return { ok: true, values };
}

/** 原 Fae @282392-282407 —— headers 文本逐行解析(冒号必须在位置 >0,整行 trim 后保留) */
export function parseHeaderLines(text: string): LineListParseResult {
  const values: string[] = [];
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]?.trim() ?? "";
    if (line === "") continue;
    if (line.indexOf(":") <= 0)
      return { ok: false, error: `Headers must be "Header-Name: value" (line ${index + 1}).` };
    values.push(line);
  }
  return { ok: true, values };
}

/** 原 Bae @282408-282416 —— args 文本按行拆分(trim 后滤空行) */
export function splitArgLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/** 剥离 JSON 中的单行与多行注释（跳过字符串字面量内部，避免误伤 URL 或路径中的 //） */
export function stripJsonComments(str: string): string {
  let out = "";
  let inString = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const next = str[i + 1];
    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        out += ch;
      }
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inString) {
      out += ch;
      if (ch === "\\") {
        if (i + 1 < str.length) {
          out += str[++i];
        }
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === "/" && next === "/" && str[i - 1] !== ":") {
      inLineComment = true;
      i++;
    } else if (ch === "/" && next === "*") {
      inBlockComment = true;
      i++;
    } else {
      out += ch;
    }
  }
  return out.trim();
}

/** 智能解析 MCP JSON 配置 (支持 mcpServers 嵌套、单服务对象、stdio 与 remote、直接粘贴 CLI 命令或 URL) */
export function parseMcpServerJson(text: string): {
  ok: true;
  name: string;
  transport: McpAddServerTransport;
  command?: string;
  args?: string[];
  env?: string[];
  url?: string;
  headers?: string[];
} | { ok: false; error: string } {
  const clean = stripJsonComments(text);
  if (!clean) return { ok: false, error: "内容不能为空" };

  // 1. 如果用户直接粘贴了 URL 地址 (http:// 或 https://)
  if (/^https?:\/\//i.test(clean)) {
    try {
      const u = new URL(clean);
      const name = u.hostname.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/^-+|-+$/g, "") || "remote-mcp";
      return { ok: true, name, transport: "http", url: clean, headers: [] };
    } catch {
      return { ok: false, error: "无效的 URL 地址" };
    }
  }

  // 2. 如果用户直接粘贴了命令行 (如 npx -y @modelcontextprotocol/server-fetch)
  if (/^(npx|uvx|node|python|python3|docker)\s+/i.test(clean)) {
    const tokens = clean.split(/\s+/).filter(Boolean);
    const command = tokens[0];
    const args = tokens.slice(1);
    const pkg = args.find((a) => a.includes("/") || (!a.startsWith("-") && a !== "npx" && a !== "uvx"));
    let extractedName = pkg ? pkg.split("/").pop()?.replace(/^server-|^mcp-server-/, "") || "mcp-server" : "mcp-server";
    extractedName = extractedName.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/^-+|-+$/g, "");
    return { ok: true, name: extractedName || "mcp-server", transport: "stdio", command, args, env: [] };
  }

  // 3. 标准 JSON 语法解析
  let parsed: unknown;
  try {
    parsed = JSON.parse(clean);
  } catch (e) {
    return { ok: false, error: `JSON 语法错误: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "JSON 根节点必须为对象" };
  }
  let serverObj: Record<string, unknown> = parsed as Record<string, unknown>;
  let extractedName = "";
  if ("mcpServers" in serverObj && serverObj.mcpServers && typeof serverObj.mcpServers === "object" && !Array.isArray(serverObj.mcpServers)) {
    const servers = serverObj.mcpServers as Record<string, unknown>;
    const keys = Object.keys(servers);
    if (keys.length === 0) return { ok: false, error: "mcpServers 中未包含任何服务器定义" };
    extractedName = keys[0];
    const candidate = servers[extractedName];
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return { ok: false, error: "mcpServers 中的服务器配置必须为对象" };
    }
    serverObj = candidate as Record<string, unknown>;
  } else if (!("command" in serverObj) && !("url" in serverObj)) {
    const keys = Object.keys(serverObj);
    const firstVal = keys.length === 1 ? serverObj[keys[0]] : undefined;
    if (keys.length === 1 && firstVal !== null && typeof firstVal === "object" && !Array.isArray(firstVal)) {
      extractedName = keys[0];
      serverObj = firstVal as Record<string, unknown>;
    }
  }
  const hasUrl = typeof serverObj.url === "string" && serverObj.url.trim() !== "";
  const rawTransport = String(serverObj.transport || serverObj.type || "").toLowerCase();
  const transport: McpAddServerTransport = rawTransport === "sse" ? "sse" : hasUrl ? "http" : "stdio";
  if (transport === "stdio") {
    const command = typeof serverObj.command === "string" ? serverObj.command.trim() : "";
    if (!command) return { ok: false, error: "缺少 command 启动命令 (如 npx)" };
    let args: string[] = [];
    if (Array.isArray(serverObj.args)) {
      args = serverObj.args.map((a) => String(a).trim()).filter(Boolean);
    }
    let env: string[] = [];
    if (serverObj.env && typeof serverObj.env === "object") {
      env = Object.entries(serverObj.env as Record<string, unknown>).map(([k, v]) => `${k}=${String(v)}`);
    }
    if (!extractedName) {
      const pkg = args.find((a) => a.includes("/") || (!a.startsWith("-") && a !== "npx" && a !== "uvx"));
      if (pkg) {
        extractedName = pkg.split("/").pop()?.replace(/^server-|^mcp-server-/, "") || "mcp-server";
      } else {
        extractedName = "mcp-server";
      }
    }
    extractedName = extractedName.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/^-+|-+$/g, "");
    return { ok: true, name: extractedName || "mcp-server", transport, command, args, env };
  } else {
    const url = String(serverObj.url || "").trim();
    if (!url) return { ok: false, error: "远程服务缺少 url 地址" };
    let headers: string[] = [];
    if (serverObj.headers && typeof serverObj.headers === "object") {
      headers = Object.entries(serverObj.headers as Record<string, unknown>).map(([k, v]) => `${k}: ${String(v)}`);
    }
    if (!extractedName) {
      try {
        const u = new URL(url);
        extractedName = u.hostname.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/^-+|-+$/g, "");
      } catch {
        extractedName = "remote-mcp";
      }
    }
    return { ok: true, name: extractedName || "remote-mcp", transport, url, headers };
  }
}

/** 原 nAn @283983-283999 —— transport 选项(渲染顺序即数组顺序) */
export const transportOptions: readonly McpTransportOption[] = [
  {
    value: "stdio",
    label: "Local command (stdio)",
    description: "Runs a command on your machine",
  },
  {
    value: "http",
    label: "HTTP (remote)",
    description: "Connects to a server by URL",
  },
  {
    value: "sse",
    label: "SSE (remote, legacy)",
    description: "Older remote protocol; prefer HTTP",
  },
];

/** 原 iAn @284000-284016 —— scope 选项(渲染顺序即数组顺序) */
export const scopeOptions: readonly McpScopeOption[] = [
  {
    value: "local",
    label: "Local",
    description: "Private to you in this project",
  },
  {
    value: "user",
    label: "User",
    description: "Available in all your projects",
  },
  {
    value: "project",
    label: "Project",
    description: "Shared via .mcp.json in this project",
  },
];

/* ════════════════════════════════════════════════════════════════════
 * 样式模块内联:var Ee @278580(IHCQeQ,55 键,styles.ts 未收录)
 * McpDialog.tsx:137-192 有同体内联副本(未导出);集成时去重
 * ════════════════════════════════════════════════════════════════════ */
export const stylesIHCQeQ = {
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
 * 组件主体:原 MDt @284017-284283
 * ════════════════════════════════════════════════════════════════════ */

/** 有意添加:Trae CN 风格带行号与语法高亮占位符的代码编辑器组件 */
function JsonCodeEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}): ReactElement {
  const lineCount = Math.max(13, (value || "").split("\n").length);
  const lineNumbers = Array.from({ length: lineCount }, (_, i) => i + 1).join("\n");
  const isEmpty = !value.trim();

  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        background: "var(--app-code-background, #18191c)",
        borderRadius: "8px",
        border: "1px solid var(--app-primary-border-color, rgba(255, 255, 255, 0.12))",
        overflow: "hidden",
        fontSize: "12px",
        fontFamily: 'Menlo, Monaco, Consolas, "Courier New", monospace',
        lineHeight: "20px",
        minHeight: "280px",
      }}
    >
      {/* 行号栏 */}
      <div
        style={{
          padding: "10px 10px 10px 12px",
          textAlign: "right",
          color: "var(--app-disabled-foreground, rgba(255, 255, 255, 0.28))",
          userSelect: "none",
          whiteSpace: "pre",
          borderRight: "1px solid var(--app-primary-border-color, rgba(255, 255, 255, 0.08))",
          background: "rgba(0, 0, 0, 0.25)",
          minWidth: "28px",
        }}
      >
        {lineNumbers}
      </div>

      {/* 编辑区域 */}
      <div style={{ position: "relative", flex: 1 }}>
        {isEmpty && (
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              padding: "10px 12px",
              pointerEvents: "none",
              whiteSpace: "pre",
              lineHeight: "20px",
              color: "rgba(255, 255, 255, 0.4)",
            }}
          >
            <span style={{ color: "rgba(255,255,255,0.45)" }}>// 示例:</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>// &#123;</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>//   </span><span style={{ color: "#f87171" }}>"mcpServers"</span><span style={{ color: "rgba(255,255,255,0.45)" }}>: &#123;</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>//     </span><span style={{ color: "#f87171" }}>"example-server"</span><span style={{ color: "rgba(255,255,255,0.45)" }}>: &#123;</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>//       </span><span style={{ color: "#f87171" }}>"command"</span><span style={{ color: "rgba(255,255,255,0.45)" }}>: </span><span style={{ color: "#34d399" }}>"npx"</span><span style={{ color: "rgba(255,255,255,0.45)" }}>,</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>//       </span><span style={{ color: "#f87171" }}>"args"</span><span style={{ color: "rgba(255,255,255,0.45)" }}>: [</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>//         </span><span style={{ color: "#34d399" }}>"-y"</span><span style={{ color: "rgba(255,255,255,0.45)" }}>,</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>//         </span><span style={{ color: "#34d399" }}>"mcp-server-example"</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>//       ]</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>//     &#125;</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>//   &#125;</span>{"\n"}
            <span style={{ color: "rgba(255,255,255,0.45)" }}>// &#125;</span>
          </div>
        )}
        <textarea
          style={{
            width: "100%",
            height: "100%",
            boxSizing: "border-box",
            padding: "10px 12px",
            background: "transparent",
            border: "none",
            outline: "none",
            color: "var(--app-primary-foreground, #e2e8f0)",
            fontFamily: "inherit",
            fontSize: "inherit",
            lineHeight: "20px",
            resize: "vertical",
            whiteSpace: "pre",
            tabSize: 2,
            minHeight: "280px",
          }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Tab") {
              e.preventDefault();
              const target = e.currentTarget;
              const start = target.selectionStart;
              const end = target.selectionEnd;
              const val = target.value;
              if (e.shiftKey) {
                const before = val.substring(0, start);
                const after = val.substring(end);
                if (before.endsWith("  ")) {
                  const newVal = before.slice(0, -2) + after;
                  onChange(newVal);
                  requestAnimationFrame(() => {
                    target.selectionStart = target.selectionEnd = Math.max(0, start - 2);
                  });
                }
              } else {
                const newVal = val.substring(0, start) + "  " + val.substring(end);
                onChange(newVal);
                requestAnimationFrame(() => {
                  target.selectionStart = target.selectionEnd = start + 2;
                });
              }
            }
          }}
          spellCheck={false}
        />
      </div>
    </div>
  );
}

/** 原 MDt @284017 —— 添加 MCP 服务器表单 */
export function McpAddServerForm({
  onSubmit,
  onBack,
  onBusyChange,
  initialJsonMode = false,
}: McpAddServerFormProps): ReactElement {
  const [name, setName] = useState(""); // 原 i/o = B("") @284018
  const [transport, setTransport] = useState<McpAddServerTransport>("stdio"); // 原 r/s = B("stdio") @284019
  const [scope, setScope] = useState<McpAddServerScope>("local"); // 原 a/l = B("local") @284020
  const [command, setCommand] = useState(""); // 原 c/d = B("") @284021
  const [argsText, setArgsText] = useState(""); // 原 u/h = B("") @284022
  const [envText, setEnvText] = useState(""); // 原 p/f = B("") @284023
  const [url, setUrl] = useState(""); // 原 g/y = B("") @284024
  const [headersText, setHeadersText] = useState(""); // 原 b/_ = B("") @284025
  const [busy, setBusy] = useState(false); // 原 x/w = B(!1) @284026
  const [error, setError] = useState<string | null>(null); // 原 C/S = B(null) @284027
  const [jsonConfigMode, setJsonConfigMode] = useState(initialJsonMode);
  const [rawJsonText, setRawJsonText] = useState("");

  /** 键盘激活辅助：role="button" 支持 Enter / Space */
  function handleRoleButtonKeyDown(e: React.KeyboardEvent, action: () => void): void {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!e.repeat) action();
    }
  }

  function applyParsedJsonToForm(showParseError: boolean): boolean {
    if (!rawJsonText.trim()) return false;
    const res = parseMcpServerJson(rawJsonText);
    if (!res.ok) {
      if (showParseError) setError(res.error);
      return false;
    }
    setName(res.name);
    setTransport(res.transport);
    if (res.transport === "stdio") {
      setCommand(res.command || "");
      setArgsText((res.args || []).join("\n"));
      setEnvText((res.env || []).join("\n"));
    } else {
      setUrl(res.url || "");
      setHeadersText((res.headers || []).join("\n"));
    }
    return true;
  }

  function toggleJsonConfigMode(): void {
    if (!jsonConfigMode) {
      if (!rawJsonText.trim()) {
        const parsedEnv = parseEnvLines(envText);
        const envEntries = parsedEnv.ok
          ? parsedEnv.values.map((v) => {
              const eq = v.indexOf("=");
              return [v.slice(0, eq), v.slice(eq + 1)] as const;
            })
          : [];
        const sample = {
          mcpServers: {
            [name.trim() || "example-server"]:
              transport === "stdio"
                ? {
                    command: command.trim() || "npx",
                    args: splitArgLines(argsText).length > 0 ? splitArgLines(argsText) : ["-y", "mcp-server-example"],
                    ...(envEntries.length > 0 ? { env: Object.fromEntries(envEntries) } : {}),
                  }
                : {
                    url: url.trim() || "https://example.com/mcp",
                  },
          },
        };
        setRawJsonText(JSON.stringify(sample, null, 2));
      }
    } else {
      applyParsedJsonToForm(false);
    }
    setJsonConfigMode(!jsonConfigMode);
    setError(null);
  }

  function formatRawJson(): void {
    if (!rawJsonText.trim()) return;
    try {
      const clean = stripJsonComments(rawJsonText);
      const parsed = JSON.parse(clean);
      setRawJsonText(JSON.stringify(parsed, null, 2));
      setError(null);
    } catch {
      setError("JSON 格式错误，无法自动格式化");
    }
  }

  function syncJsonToForm(): void {
    if (applyParsedJsonToForm(true)) {
      setJsonConfigMode(false);
    }
  }

  /** 原 E @284028-284069 —— 提交(校验 → 构造 config → await onSubmit) */
  async function handleSubmit(): Promise<void> {
    if (busy) return;
    if (jsonConfigMode) {
      const res = parseMcpServerJson(rawJsonText);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const nameErr = validateServerName(res.name.trim());
      if (nameErr) {
        setError(nameErr);
        return;
      }
      setError(null);
      setBusy(true);
      onBusyChange(true);
      try {
        const config: McpAddServerConfig =
          res.transport === "stdio"
            ? {
              transport: "stdio",
              command: res.command!,
              args: res.args ?? [],
              env: res.env ?? [],
            }
            : {
              transport: res.transport,
              url: res.url!,
              headers: res.headers ?? [],
            };
        await onSubmit(res.name.trim(), scope, config);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Failed to add server");
      } finally {
        setBusy(false);
        onBusyChange(false);
      }
      return;
    }
    const trimmedName = name.trim(); // 原 I = i.trim()
    const nameError = validateServerName(trimmedName); // 原 L = pDt(I)
    if (nameError !== null) {
      setError(nameError);
      return;
    }
    let config: McpAddServerConfig; // 原 R
    if (transport === "stdio") {
      const trimmedCommand = command.trim(); // 原 D = c.trim()
      if (trimmedCommand === "") {
        setError("Command is required.");
        return;
      }
      const envResult = parseEnvLines(envText); // 原 V = fDt(p)
      if (!envResult.ok) {
        setError(envResult.error);
        return;
      }
      config = {
        transport: "stdio",
        command: trimmedCommand,
        args: splitArgLines(argsText), // 原 Bae(u)
        env: envResult.values,
      };
    } else {
      const trimmedUrl = url.trim(); // 原 D = g.trim()
      if (trimmedUrl === "") {
        setError("URL is required.");
        return;
      }
      const headersResult = parseHeaderLines(headersText); // 原 V = Fae(b)
      if (!headersResult.ok) {
        setError(headersResult.error);
        return;
      }
      config = { transport, url: trimmedUrl, headers: headersResult.values };
    }
    setError(null);
    setBusy(true);
    onBusyChange(true); // 原 n(!0)
    try {
      await onSubmit(trimmedName, scope, config); // 原 await e(I, a, R)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to add server");
    } finally {
      setBusy(false);
      onBusyChange(false); // 原 n(!1)
    }
  }

  return (
    <div className={stylesIHCQeQ.serverDetail}>
      {/* 头部：非 JSON 模式保留原版返回按钮与标题，JSON 模式只在右侧保留切换按钮，避免与 Dialog 外层标题重复 */}
      {!jsonConfigMode && (
        <button
          className={stylesIHCQeQ.backButton}
          onClick={onBack}
          disabled={busy}
        >
          ← Back to list
        </button>
      )}
      <div style={{ display: "flex", justifyContent: jsonConfigMode ? "flex-end" : "space-between", alignItems: "center", marginBottom: "12px" }}>
        {!jsonConfigMode && (
          <h3 className={stylesIHCQeQ.formTitle} style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
            Add MCP server
          </h3>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            role="button"
            tabIndex={0}
            className="cds-chip"
            data-active={jsonConfigMode ? "true" : "false"}
            onClick={toggleJsonConfigMode}
            onKeyDown={(ev) => handleRoleButtonKeyDown(ev, toggleJsonConfigMode)}
            style={{
              fontSize: "11px",
              padding: "4px 10px",
              display: "flex",
              alignItems: "center",
              gap: "4px",
            }}
            title={jsonConfigMode ? "切回表单填写模式" : "切换为 Trae / Antigravity 风格的 JSON 粘贴配置"}
          >
            📋 原始配置 (JSON)
          </div>
        </div>
      </div>
      {error && (
        <div className={stylesIHCQeQ.errorMessage}>
          {sanitizeBidiControlChars(error)}
        </div>
      )}
      {jsonConfigMode ? (
        <div style={{ marginBottom: "16px", padding: "14px 16px", background: "var(--app-tool-background, var(--vscode-editor-inactiveSelectionBackground, rgba(255,255,255,0.02)))", borderRadius: "8px", border: "1px solid var(--app-primary-border-color, rgba(255,255,255,0.1))" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
            <div style={{ fontSize: "12px", color: "var(--vscode-descriptionForeground, #999)", lineHeight: "1.4" }}>
              请从 MCP Servers 的介绍页面复制配置 JSON（优先使用 NPX 或 UVX 配置），并粘贴到输入框中。
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0, fontSize: "11px" }}>
              <span style={{ color: "var(--vscode-descriptionForeground, #888)", marginRight: "2px" }}>保存至:</span>
              {(["local", "user", "project"] as const).map((sc) => {
                const active = scope === sc;
                const labelMap = { local: "Local", user: "User", project: "Project" };
                return (
                  <div
                    key={sc}
                    role="button"
                    tabIndex={0}
                    className="cds-chip"
                    data-active={active ? "true" : "false"}
                    onClick={() => setScope(sc)}
                    onKeyDown={(ev) => handleRoleButtonKeyDown(ev, () => setScope(sc))}
                    style={{
                      padding: "2px 8px",
                      fontSize: "11px",
                    }}
                  >
                    {labelMap[sc]}
                  </div>
                );
              })}
            </div>
          </div>
          <JsonCodeEditor
            value={rawJsonText}
            onChange={(val) => setRawJsonText(val)}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "14px", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ fontSize: "12px", color: "var(--app-warning-accent, #eab308)", display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
              <span style={{ fontSize: "10px" }}>●</span>
              <span style={{ color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground, #bbb))", fontSize: "12px", whiteSpace: "nowrap" }}>配置前请确认来源，甄别风险</span>
            </div>
            <div style={{ display: "flex", gap: "8px", alignItems: "center", flexShrink: 0 }}>
              <div
                role="button"
                tabIndex={0}
                className="cds-inline-btn"
                onClick={formatRawJson}
                onKeyDown={(ev) => handleRoleButtonKeyDown(ev, formatRawJson)}
                style={{
                  fontSize: "12px",
                  padding: "5px 10px",
                  borderRadius: "5px",
                  cursor: "pointer",
                  background: "transparent",
                  color: "var(--app-primary-foreground, var(--vscode-foreground))",
                  border: "1px solid var(--app-primary-border-color, rgba(255,255,255,0.18))",
                  whiteSpace: "nowrap",
                  userSelect: "none",
                }}
                title="美化并对齐 JSON 缩进"
              >
                ✨ 格式化
              </div>
              <div
                role="button"
                tabIndex={0}
                className="cds-inline-btn"
                onClick={syncJsonToForm}
                onKeyDown={(ev) => handleRoleButtonKeyDown(ev, syncJsonToForm)}
                style={{
                  fontSize: "12px",
                  padding: "5px 10px",
                  borderRadius: "5px",
                  cursor: "pointer",
                  background: "transparent",
                  color: "var(--app-primary-foreground, var(--vscode-foreground))",
                  border: "1px solid var(--app-primary-border-color, rgba(255,255,255,0.18))",
                  whiteSpace: "nowrap",
                  userSelect: "none",
                }}
                title="解析并同步到常规表单中"
              >
                解析至表单 ↓
              </div>
              <div
                role="button"
                tabIndex={0}
                className="cds-inline-btn"
                onClick={() => { if (!busy) onBack(); }}
                onKeyDown={(ev) => handleRoleButtonKeyDown(ev, () => { if (!busy) onBack(); })}
                style={{
                  fontSize: "12px",
                  padding: "5px 16px",
                  borderRadius: "5px",
                  cursor: busy ? "not-allowed" : "pointer",
                  background: "transparent",
                  border: "1px solid var(--app-primary-border-color, rgba(128,128,128,0.35))",
                  color: "var(--app-primary-foreground, var(--vscode-foreground))",
                  whiteSpace: "nowrap",
                  userSelect: "none",
                }}
              >
                取消
              </div>
              <div
                role="button"
                tabIndex={0}
                className="cds-inline-btn"
                onClick={handleSubmit}
                onKeyDown={(ev) => handleRoleButtonKeyDown(ev, () => { void handleSubmit(); })}
                style={{
                  fontSize: "12px",
                  padding: "5px 20px",
                  borderRadius: "5px",
                  cursor: busy ? "not-allowed" : "pointer",
                  background: "var(--app-button-background, var(--vscode-button-background, #0e639c))",
                  color: "var(--app-button-foreground, var(--vscode-button-foreground, #fff))",
                  fontWeight: 600,
                  opacity: busy ? 0.6 : 1,
                  whiteSpace: "nowrap",
                  userSelect: "none",
                }}
              >
                {busy ? "添加中…" : "确认"}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className={stylesIHCQeQ.formField}>
            <label className={stylesIHCQeQ.formLabel} htmlFor="mcp-add-name">
              Name
            </label>
            <input
              id="mcp-add-name"
              type="text"
              className={stylesIHCQeQ.formInput}
              placeholder="example-tools"
              value={name}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
            />
          </div>
          <div className={stylesIHCQeQ.formField}>
            <span className={stylesIHCQeQ.formLabel}>Transport</span>
            <div
              className={stylesIHCQeQ.optionGroup}
              role="group"
              aria-label="Transport"
              style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}
            >
              {transportOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  data-option={option.value}
                  className={`${stylesIHCQeQ.scopeOption} ${transport === option.value ? stylesIHCQeQ.scopeOptionSelected : ""}`}
                  aria-pressed={transport === option.value}
                  onClick={() => setTransport(option.value)}
                  style={{
                    padding: "8px 6px",
                    textAlign: "left",
                    minHeight: "44px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                  }}
                >
                  <div className={stylesIHCQeQ.scopeOptionText}>
                    <span className={stylesIHCQeQ.scopeOptionLabel}>{option.label}</span>
                    <span className={stylesIHCQeQ.scopeOptionDescription}>{option.description}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
          {transport === "stdio" ? (
            <>
              <div className={stylesIHCQeQ.formField}>
                <label className={stylesIHCQeQ.formLabel} htmlFor="mcp-add-command">
                  Command
                </label>
                <input
                  id="mcp-add-command"
                  type="text"
                  className={stylesIHCQeQ.formInput}
                  placeholder="npx"
                  value={command}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => setCommand(event.target.value)}
                />
              </div>
              <div className={stylesIHCQeQ.formField}>
                <label className={stylesIHCQeQ.formLabel} htmlFor="mcp-add-args">
                  Arguments (one per line)
                </label>
                <textarea
                  id="mcp-add-args"
                  className={stylesIHCQeQ.formTextarea}
                  style={{ minHeight: "48px", height: "48px", resize: "vertical" }}
                  value={argsText}
                  onChange={(event: ChangeEvent<HTMLTextAreaElement>) => setArgsText(event.target.value)}
                />
              </div>
              <div className={stylesIHCQeQ.formField}>
                <label className={stylesIHCQeQ.formLabel} htmlFor="mcp-add-env">
                  Environment variables (KEY=value, one per line)
                </label>
                <textarea
                  id="mcp-add-env"
                  className={stylesIHCQeQ.formTextarea}
                  style={{ minHeight: "48px", height: "48px", resize: "vertical" }}
                  value={envText}
                  onChange={(event: ChangeEvent<HTMLTextAreaElement>) => setEnvText(event.target.value)}
                />
              </div>
            </>
          ) : (
            <>
              <div className={stylesIHCQeQ.formField}>
                <label className={stylesIHCQeQ.formLabel} htmlFor="mcp-add-url">
                  URL
                </label>
                <input
                  id="mcp-add-url"
                  type="text"
                  className={stylesIHCQeQ.formInput}
                  placeholder="https://example.com/mcp"
                  value={url}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => setUrl(event.target.value)}
                />
              </div>
              <div className={stylesIHCQeQ.formField}>
                <label className={stylesIHCQeQ.formLabel} htmlFor="mcp-add-headers">
                  Headers (Header-Name: value, one per line)
                </label>
                <textarea
                  id="mcp-add-headers"
                  className={stylesIHCQeQ.formTextarea}
                  style={{ minHeight: "48px", height: "48px", resize: "vertical" }}
                  value={headersText}
                  onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
                    setHeadersText(event.target.value)
                  }
                />
              </div>
            </>
          )}
          <div className={stylesIHCQeQ.formField}>
            <span className={stylesIHCQeQ.formLabel}>Scope</span>
            <div
              className={stylesIHCQeQ.optionGroup}
              role="group"
              aria-label="Scope"
              style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}
            >
              {scopeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  data-option={option.value}
                  className={`${stylesIHCQeQ.scopeOption} ${scope === option.value ? stylesIHCQeQ.scopeOptionSelected : ""}`}
                  aria-pressed={scope === option.value}
                  onClick={() => setScope(option.value)}
                  style={{
                    padding: "8px 6px",
                    textAlign: "left",
                    minHeight: "44px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                  }}
                >
                  <div className={stylesIHCQeQ.scopeOptionText}>
                    <span className={stylesIHCQeQ.scopeOptionLabel}>{option.label}</span>
                    <span className={stylesIHCQeQ.scopeOptionDescription}>{option.description}</span>
                  </div>
                </button>
              ))}
            </div>
            {scope === "project" && (
              <div className={stylesIHCQeQ.scopeWarning}>
                Saved to .mcp.json and shared with everyone who opens this project. In IDE sessions,
                project servers connect without a separate approval step. If no folder is open, this
                writes to your home directory.
              </div>
            )}
          </div>
          <div className={stylesIHCQeQ.formActions}>
            <button
              className={`${stylesIHCQeQ.actionButton} ${stylesIHCQeQ.primaryButton}`}
              onClick={handleSubmit}
              disabled={busy}
            >
              {busy ? "Adding…" : "Add server"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
