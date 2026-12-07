/**
 * SettingsCenterDialog.tsx —— 有意添加(用户定制):Antigravity / Trae CN 风格统一双栏设置中心。
 *
 * 视觉与交互完全对齐 Trae CN 与 Antigravity IDE:
 *  - 左侧边栏导航: 用户概览 + 分类列表 (通用/权限/模型/MCP/Hooks/记忆/技能/插件/关于)
 *  - 右侧主视窗: 规整卡片行结构 (标题 + 描述 + 右对齐控件:开关/下拉/按钮/Badge)
 *  - 全链路联动: 支持一键切到对应管理面、MCP JSON 快速添加、模型供应商配置等
 */

import { useState, useEffect, useCallback, type ReactElement, type ReactNode } from "react";
import { Dialog } from "../PluginsDialog";
import { ModelProviderSection } from "../ModelProviderSection/ModelProviderSection";

export type SettingsTabId =
  | "general"
  | "permissions"
  | "models"
  | "mcp"
  | "hooks"
  | "memory"
  | "commands"
  | "plugins"
  | "about";

export interface SettingsCenterDialogProps {
  isOpen: boolean;
  onClose: () => void;
  session: unknown;
  context: unknown;
  initialTab?: SettingsTabId;
  onOpenMcpDialog?: (initialJson?: boolean, initialServer?: string) => void;
  onOpenHooksDialog?: (initialAdd?: boolean) => void;
  onOpenPermissionsDialog?: () => void;
  onOpenMemoryDialog?: (kind: "memory" | "instructions") => void;
  onOpenPluginsDialog?: () => void;
}

interface NavItem {
  id: SettingsTabId;
  label: string;
  icon: ReactElement;
  badge?: string;
}

function NavSvgIcon({ paths }: { paths: string[] }): ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.85 }}>
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: "general", label: "通用与偏好", icon: <NavSvgIcon paths={["M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z", "M13.3 9.7a1.2 1.2 0 0 0 .2 1.3l.1.1a1.4 1.4 0 1 1-2 2l-.1-.1a1.2 1.2 0 0 0-1.3-.2 1.2 1.2 0 0 0-.7 1.1V14a1.4 1.4 0 1 1-2.8 0v-.1a1.2 1.2 0 0 0-.8-1.1 1.2 1.2 0 0 0-1.3.2l-.1.1a1.4 1.4 0 1 1-2-2l.1-.1a1.2 1.2 0 0 0 .2-1.3 1.2 1.2 0 0 0-1.1-.7H2a1.4 1.4 0 1 1 0-2.8h.1a1.2 1.2 0 0 0 1.1-.8 1.2 1.2 0 0 0-.2-1.3l-.1-.1a1.4 1.4 0 1 1 2-2l.1.1a1.2 1.2 0 0 0 1.3.2H6.5a1.2 1.2 0 0 0 .7-1.1V2a1.4 1.4 0 1 1 2.8 0v.1a1.2 1.2 0 0 0 .7 1.1 1.2 1.2 0 0 0 1.3-.2l.1-.1a1.4 1.4 0 1 1 2 2l-.1.1a1.2 1.2 0 0 0-.2 1.3v.1a1.2 1.2 0 0 0 1.1.7H14a1.4 1.4 0 1 1 0 2.8h-.1a1.2 1.2 0 0 0-1.1.7Z"]} /> },
  { id: "permissions", label: "权限审批", icon: <NavSvgIcon paths={["M8 1.5 2.5 4v3.8c0 3.2 2.3 6 5.5 6.7 3.2-.7 5.5-3.5 5.5-6.7V4L8 1.5Z", "M6 8l1.5 1.5L10.5 6.5"]} /> },
  { id: "models", label: "模型与供应商", icon: <NavSvgIcon paths={["M3 4.5h10v7H3z", "M6 11.5V14", "M10 11.5V14", "M8 2v2.5", "M6 8h.01", "M10 8h.01"]} /> },
  { id: "mcp", label: "MCP 服务器", icon: <NavSvgIcon paths={["M6 2v3", "M10 2v3", "M4 5h8v3a4 4 0 0 1-8 0V5Z", "M8 12v2"]} /> },
  { id: "hooks", label: "自动化 Hooks", icon: <NavSvgIcon paths={["M9.5 2.5a2 2 0 1 1-3 1.7V10a2.5 2.5 0 0 0 5 0V8.5", "M5 6H3", "M13 6h-2"]} /> },
  { id: "memory", label: "规则与记忆", icon: <NavSvgIcon paths={["M3 3.5A1.5 1.5 0 0 1 4.5 2h7A1.5 1.5 0 0 1 13 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 12.5v-9Z", "M5.5 5.5h5", "M5.5 8h5", "M5.5 10.5h3"]} /> },
  { id: "commands", label: "技能与命令", icon: <NavSvgIcon paths={["M3 4l4 4-4 4", "M8.5 12H13"]} /> },
  { id: "plugins", label: "插件市场", icon: <NavSvgIcon paths={["M14 5.5 8 2 2 5.5v5L8 14l6-3.5v-5Z", "M2 5.5 8 9l6-3.5", "M8 9v5"]} /> },
  { id: "about", label: "关于与状态", icon: <NavSvgIcon paths={["M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12Z", "M8 7.5V11", "M8 5.2h.01"]} /> },
];

/** SettingRow: 类似 Trae 的规整卡片行 */
function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "12px 14px",
        marginBottom: "8px",
        borderRadius: "6px",
        background: "var(--app-tool-background, var(--vscode-editor-inactiveSelectionBackground, rgba(255,255,255,0.03)))",
        border: "1px solid var(--app-primary-border-color, var(--vscode-widget-border, rgba(255,255,255,0.08)))",
      }}
    >
      <div style={{ flex: 1, paddingRight: "16px" }}>
        <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--app-primary-foreground, var(--vscode-foreground))" }}>
          {title}
        </div>
        {description && (
          <div
            style={{
              fontSize: "11px",
              color: "var(--vscode-descriptionForeground, rgba(255,255,255,0.6))",
              marginTop: "4px",
              lineHeight: "1.35",
            }}
          >
            {description}
          </div>
        )}
      </div>
      <div style={{ flexShrink: 0 }}>{children}</div>
    </div>
  );
}

/** 分组标题 */
function SectionTitle({ title }: { title: string }): ReactElement {
  return (
    <div
      style={{
        fontSize: "12px",
        fontWeight: 600,
        color: "var(--vscode-descriptionForeground, #888)",
        marginTop: "16px",
        marginBottom: "8px",
        textTransform: "uppercase",
        letterSpacing: "0.5px",
      }}
    >
      {title}
    </div>
  );
}

interface McpServerItem {
  name: string;
  status: string;
  scope?: string;
  config?: {
    transport?: string;
    command?: string;
    url?: string;
  };
}

export function SettingsCenterDialog({
  isOpen,
  onClose,
  session,
  context,
  initialTab = "general",
  onOpenMcpDialog,
  onOpenHooksDialog,
  onOpenPermissionsDialog,
  onOpenMemoryDialog,
  onOpenPluginsDialog,
}: SettingsCenterDialogProps): ReactElement | null {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [mcpLoading, setMcpLoading] = useState(false);
  const [hooksCount, setHooksCount] = useState<number | null>(null);

  const sess = session as {
    config?: { value?: Record<string, unknown> };
    authStatus?: { value?: { email?: string; subscriptionTier?: string } };
    setPermissionMode?: (mode: string) => Promise<void>;
    restartClaude?: () => void;
    getMcpServers?: () => Promise<{ mcpServers?: McpServerItem[] }>;
    getHooksListingIfRunning?: () => Promise<{ listing?: Record<string, unknown> }>;
  };

  const fetchMcp = useCallback(async () => {
    if (!sess.getMcpServers) return;
    try {
      setMcpLoading(true);
      const res = await sess.getMcpServers();
      if (res?.mcpServers && Array.isArray(res.mcpServers)) {
        setMcpServers(res.mcpServers);
      }
    } catch {
      // ignore
    } finally {
      setMcpLoading(false);
    }
  }, [sess]);

  const fetchHooks = useCallback(async () => {
    if (!sess.getHooksListingIfRunning) return;
    try {
      const res = await sess.getHooksListingIfRunning();
      if (res?.listing && typeof res.listing === "object") {
        setHooksCount(Object.keys(res.listing).length);
      }
    } catch {
      // ignore
    }
  }, [sess]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      void fetchMcp();
      void fetchHooks();
    }
  }, [isOpen, initialTab, fetchMcp, fetchHooks]);

  if (!isOpen) return null;

  const filteredNav = NAV_ITEMS.filter(
    (item) =>
      !searchQuery.trim() ||
      item.label.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <Dialog
      title="设置中心 (Settings)"
      onClose={onClose}
      width={940}
      maxWidth={980}
      scrollInside={false}
    >
      <div
        style={{
          display: "flex",
          height: "600px",
          maxHeight: "75vh",
          margin: "-12px -16px",
          background: "var(--app-secondary-background, var(--vscode-editor-background))",
        }}
      >
        {/* 左侧边栏导航 (对齐 Trae CN) */}
        <div
          style={{
            width: "230px",
            flexShrink: 0,
            background: "var(--app-secondary-background, var(--vscode-sideBar-background, #1e1e1e))",
            borderRight: "1px solid var(--app-primary-border-color, var(--vscode-widget-border, rgba(255,255,255,0.08)))",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* 用户/产品概览卡片 */}
          <div
            style={{
              padding: "16px 14px",
              borderBottom: "1px solid var(--app-primary-border-color, var(--vscode-widget-border, rgba(255,255,255,0.08)))",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "8px",
                  background: "var(--brand, #c6613f)",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />
                </svg>
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: "13px", color: "var(--app-primary-foreground, var(--vscode-foreground))" }}>
                  Gode Code
                </div>
                <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground, #888)" }}>
                  2.1.317 · Antigravity IDE
                </div>
              </div>
            </div>
            {/* 搜索框 */}
            <div style={{ marginTop: "12px", position: "relative" }}>
              <input
                type="text"
                placeholder="⌘F 搜索设置..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "5px 10px 5px 28px",
                  fontSize: "12px",
                  borderRadius: "5px",
                  background: "var(--app-input-background, var(--vscode-input-background, #252526))",
                  color: "var(--app-input-foreground, var(--vscode-input-foreground, #fff))",
                  border: "1px solid var(--app-input-border, var(--vscode-input-border, rgba(255,255,255,0.12)))",
                  outline: "none",
                }}
              />
              <span
                style={{
                  position: "absolute",
                  left: "9px",
                  top: "7px",
                  opacity: 0.6,
                  display: "inline-flex",
                  pointerEvents: "none",
                }}
              >
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <circle cx="7" cy="7" r="4.5" />
                  <path d="M10.5 10.5 14 14" />
                </svg>
              </span>
            </div>
          </div>

          {/* 分类菜单项 */}
          <div style={{ flex: 1, overflowY: "auto", padding: "8px 6px" }}>
            {filteredNav.map((item) => {
              const active = activeTab === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    marginBottom: "2px",
                    cursor: "pointer",
                    fontSize: "12px",
                    fontWeight: active ? 600 : 400,
                    color: active
                      ? "var(--app-nav-active-foreground, var(--vscode-foreground, #fff))"
                      : "var(--app-secondary-foreground, var(--vscode-descriptionForeground, #ccc))",
                    background: active
                      ? "var(--app-nav-active-background, var(--vscode-list-activeSelectionBackground, rgba(255,255,255,0.1)))"
                      : "transparent",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span>{item.icon}</span>
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      style={{
                        fontSize: "10px",
                        padding: "1px 6px",
                        borderRadius: "10px",
                        background: "var(--app-badge-background, var(--vscode-badge-background, #333))",
                        color: "var(--app-badge-foreground, var(--vscode-badge-foreground, #fff))",
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 右侧主设置面板内容 */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "20px 24px",
            background: "var(--app-secondary-background, var(--vscode-editor-background))",
          }}
        >
          {activeTab === "general" && (
            <div>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 600 }}>
                ⚙️ 通用与偏好设置
              </h2>
              <div style={{ fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))", marginBottom: "16px" }}>
                配置运行环境、界面语言、新会话打开行为与终端交互偏好。
              </div>

              <SectionTitle title="偏好设置" />
              <SettingRow
                title="默认启动窗口"
                description="选择下次打开 Claude 时默认展开的位置"
              >
                <select
                  style={{
                    padding: "4px 8px",
                    fontSize: "12px",
                    borderRadius: "4px",
                    background: "var(--app-input-background, var(--vscode-dropdown-background, #252526))",
                    color: "var(--app-input-foreground, var(--vscode-dropdown-foreground, #fff))",
                    border: "1px solid var(--app-input-border, var(--vscode-dropdown-border, rgba(255,255,255,0.15)))",
                  }}
                  defaultValue="tab"
                >
                  <option value="tab">独立编辑器标签页 (推荐)</option>
                  <option value="sidebar">固定在侧边栏打开</option>
                </select>
              </SettingRow>

              <SettingRow
                title="快捷键风格"
                description="对 IDE 中的各个操作的快捷键风格进行自定义设置"
              >
                <div style={{ fontSize: "12px", opacity: 0.85 }}>使用 VS Code 快捷键风格</div>
              </SettingRow>

              <SettingRow
                title="发送按键"
                description="选择对话输入框中发送消息的按键触发方式"
              >
                <select
                  style={{
                    padding: "4px 8px",
                    fontSize: "12px",
                    borderRadius: "4px",
                    background: "var(--app-input-background, var(--vscode-dropdown-background, #252526))",
                    color: "var(--app-input-foreground, var(--vscode-dropdown-foreground, #fff))",
                    border: "1px solid var(--app-input-border, var(--vscode-dropdown-border, rgba(255,255,255,0.15)))",
                  }}
                  defaultValue="enter"
                >
                  <option value="enter">Enter 发送 (Shift+Enter 换行)</option>
                  <option value="cmdEnter">⌘/Ctrl + Enter 发送</option>
                </select>
              </SettingRow>

              <SettingRow
                title="自动接受文件变更 (Auto-accept edits)"
                description="智能体在执行微小文件修改时无需每次人工点击确认"
              >
                <input type="checkbox" defaultChecked style={{ transform: "scale(1.15)" }} />
              </SettingRow>

              <SectionTitle title="界面与语言" />
              <SettingRow
                title="语言"
                description="自动将 Gode Code UI 控件与提示语渲染为地道简体中文 (原版 UI 中文显示层)"
              >
                <div
                  style={{
                    fontSize: "12px",
                    padding: "4px 10px",
                    borderRadius: "4px",
                    background: "var(--app-badge-background, var(--vscode-badge-background, #2b313c))",
                    color: "var(--app-badge-foreground, var(--vscode-badge-foreground, #fff))",
                    fontWeight: 500,
                  }}
                >
                  简体中文 (默认已激活)
                </div>
              </SettingRow>

              <SectionTitle title="系统与调试" />
              <SettingRow
                title="重启 Claude 引擎"
                description="当遇到连接异常或修改环境配置后，平滑重启后端守护进程"
              >
                <button className="cds-inline-btn"
                  onClick={() => sess.restartClaude?.()}
                  style={{
                    padding: "4px 12px",
                    fontSize: "12px",
                    borderRadius: "4px",
                    cursor: "pointer",
                    background: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, #3a3d41))",
                    color: "var(--app-secondary-button-foreground, var(--vscode-button-secondaryForeground, #fff))",
                    border: "none",
                  }}
                >
                  重启服务
                </button>
              </SettingRow>
            </div>
          )}

          {activeTab === "permissions" && (
            <div>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 600 }}>
                🔒 权限与执行审批
              </h2>
              <div style={{ fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))", marginBottom: "16px" }}>
                管理敏感终端命令、文件读写与外部网络请求的安全审批策略。
              </div>

              <SectionTitle title="安全模式" />
              <SettingRow
                title="默认权限策略"
                description="选择工具调用的拦截强度。在自动模式下，常规操作无需审批，仅破坏性命令触发确认"
              >
                <select
                  style={{
                    padding: "4px 8px",
                    fontSize: "12px",
                    borderRadius: "4px",
                    background: "var(--app-input-background, var(--vscode-dropdown-background, #252526))",
                    color: "var(--app-input-foreground, var(--vscode-dropdown-foreground, #fff))",
                    border: "1px solid var(--app-input-border, var(--vscode-dropdown-border, rgba(255,255,255,0.15)))",
                  }}
                  defaultValue="auto"
                >
                  <option value="auto">自动允许常规操作 (推荐)</option>
                  <option value="prompt">每次调用均需手动确认</option>
                  <option value="strict">严格安全模式 (禁止非白名单命令)</option>
                </select>
              </SettingRow>

              <SectionTitle title="审批规则清单" />
              <SettingRow
                title="自定义审批规则"
                description="查看、添加或删除特定 Bash 匹配器和命令的永久允许/阻止规则"
              >
                <button className="cds-inline-btn"
                  onClick={() => {
                    onClose();
                    onOpenPermissionsDialog?.();
                  }}
                  style={{
                    padding: "5px 12px",
                    fontSize: "12px",
                    borderRadius: "4px",
                    cursor: "pointer",
                    background: "var(--app-button-background, var(--vscode-button-background, #0e639c))",
                    color: "#fff",
                    border: "none",
                    fontWeight: 500,
                  }}
                >
                  打开权限规则管理 →
                </button>
              </SettingRow>
            </div>
          )}

          {activeTab === "models" && (
            <div>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 600 }}>
                🤖 模型与自定义供应商
              </h2>
              <div style={{ fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))", marginBottom: "16px" }}>
                配置自定义模型网关（DeepSeek、OpenAI、Ollama、vLLM、智谱、Claude），自定义路由与请求头。
              </div>
              {/* 直接内联呈现强大的 ModelProviderSection */}
              <div
                style={{
                  background: "var(--app-secondary-background, var(--vscode-editor-background))",
                  borderRadius: "6px",
                  padding: "4px 0",
                }}
              >
                <ModelProviderSection context={context as never} onClose={onClose} />
              </div>
            </div>
          )}

          {activeTab === "mcp" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
                <div>
                  <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 600 }}>
                    🔌 MCP (Model Context Protocol) 服务器
                  </h2>
                  <div style={{ fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))" }}>
                    连接本地命令或远程服务，让智能体获得访问网页抓取、文件系统、数据库和 API 的超能力。
                  </div>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button className="cds-inline-btn"
                    onClick={() => {
                      onClose();
                      onOpenMcpDialog?.(true); // 直达 JSON 手动模式 (图 1)
                    }}
                    style={{
                      padding: "6px 12px",
                      fontSize: "12px",
                      borderRadius: "4px",
                      cursor: "pointer",
                      background: "var(--app-button-background, var(--vscode-button-background, #0e639c))",
                      color: "#fff",
                      border: "none",
                      fontWeight: 600,
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <span>➕ 📋 粘贴配置 (JSON)</span>
                  </button>
                  <button className="cds-inline-btn"
                    onClick={() => {
                      onClose();
                      onOpenMcpDialog?.(false);
                    }}
                    style={{
                      padding: "6px 12px",
                      fontSize: "12px",
                      borderRadius: "4px",
                      cursor: "pointer",
                      background: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, #3a3d41))",
                      color: "var(--app-secondary-button-foreground, var(--vscode-button-secondaryForeground, #fff))",
                      border: "none",
                      fontWeight: 500,
                    }}
                  >
                    <span>表单添加</span>
                  </button>
                  <button className="cds-inline-btn"
                    onClick={() => void fetchMcp()}
                    style={{
                      padding: "6px 10px",
                      fontSize: "12px",
                      borderRadius: "4px",
                      cursor: "pointer",
                      background: "transparent",
                      color: "var(--app-primary-foreground, var(--vscode-foreground))",
                      border: "1px solid var(--vscode-widget-border, rgba(255,255,255,0.15))",
                    }}
                    title="刷新服务器列表"
                  >
                    🔄
                  </button>
                </div>
              </div>

              {/* 已安装 MCP 服务器列表 */}
              <SectionTitle title={`已安装服务器 (${mcpServers.length})`} />
              {mcpLoading ? (
                <div style={{ padding: "12px", fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))" }}>
                  正在读取 MCP 服务器列表...
                </div>
              ) : mcpServers.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "16px" }}>
                  {mcpServers.map((s) => {
                    const isConnected = s.status === "connected";
                    const isConnecting = s.status === "pending" || s.status === "needs-auth";
                    const statusColor = isConnected ? "#4ade80" : isConnecting ? "#facc15" : "#888";
                    return (
                      <div
                        key={s.name}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "10px 14px",
                          borderRadius: "6px",
                          background: "var(--app-tool-background, var(--vscode-editor-inactiveSelectionBackground, rgba(255,255,255,0.03)))",
                          border: "1px solid var(--app-primary-border-color, var(--vscode-widget-border, rgba(255,255,255,0.08)))",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <span style={{ color: statusColor, fontSize: "10px" }}>●</span>
                          <div>
                            <span style={{ fontWeight: 600, fontSize: "13px" }}>{s.name}</span>
                            {s.scope && (
                              <span
                                style={{
                                  marginLeft: "8px",
                                  fontSize: "10px",
                                  padding: "1px 6px",
                                  borderRadius: "4px",
                                  background: "var(--app-badge-background, var(--vscode-badge-background, #333))",
                                  color: "var(--app-badge-foreground, var(--vscode-badge-foreground, #fff))",
                                }}
                              >
                                {s.scope}
                              </span>
                            )}
                            {s.config?.transport && (
                              <span style={{ marginLeft: "6px", fontSize: "11px", opacity: 0.6 }}>
                                ({s.config.transport})
                              </span>
                            )}
                          </div>
                        </div>
                        <button className="cds-inline-btn"
                          onClick={() => {
                            onClose();
                            onOpenMcpDialog?.(false, s.name);
                          }}
                          style={{
                            padding: "4px 10px",
                            fontSize: "11px",
                            borderRadius: "4px",
                            cursor: "pointer",
                            background: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, #3a3d41))",
                            color: "var(--app-secondary-button-foreground, var(--vscode-button-secondaryForeground, #fff))",
                            border: "none",
                          }}
                        >
                          管理 →
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  style={{
                    padding: "16px",
                    textAlign: "center",
                    borderRadius: "6px",
                    background: "rgba(255,255,255,0.02)",
                    border: "1px dashed var(--vscode-widget-border, rgba(255,255,255,0.12))",
                    marginBottom: "16px",
                    fontSize: "12px",
                    color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))",
                  }}
                >
                  暂无已配置的 MCP 服务器。点击上方「➕ 📋 粘贴配置 (JSON)」快速导入。
                </div>
              )}

              <SectionTitle title="常用扩展推荐 (一键免配命令行)" />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                {[
                  { name: "Fetch", desc: "网页抓取与 Markdown 内容解析", type: "stdio", pkg: "@modelcontextprotocol/server-fetch" },
                  { name: "Filesystem", desc: "本地目录与工程文件深度读写", type: "stdio", pkg: "@modelcontextprotocol/server-filesystem" },
                  { name: "Brave Search", desc: "互联网高精度实时搜索引擎", type: "stdio", pkg: "@modelcontextprotocol/server-brave-search" },
                  { name: "GitHub", desc: "仓库 Issue、PR、提交记录协作", type: "stdio", pkg: "@modelcontextprotocol/server-github" },
                ].map((s) => (
                  <div
                    key={s.name}
                    style={{
                      padding: "10px 12px",
                      borderRadius: "6px",
                      background: "var(--app-tool-background, var(--vscode-editor-inactiveSelectionBackground, rgba(255,255,255,0.03)))",
                      border: "1px solid var(--app-primary-border-color, var(--vscode-widget-border, rgba(255,255,255,0.08)))",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontWeight: 600, fontSize: "13px" }}>{s.name}</span>
                      <span style={{ fontSize: "10px", color: "var(--app-badge-foreground, var(--vscode-badge-foreground))", background: "var(--app-badge-background, var(--vscode-badge-background))", padding: "1px 5px", borderRadius: "3px" }}>
                        {s.type}
                      </span>
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))", margin: "4px 0 6px 0" }}>
                      {s.desc}
                    </div>
                    <code style={{ fontSize: "10px", opacity: 0.7, wordBreak: "break-all" }}>{s.pkg}</code>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "hooks" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
                <div>
                  <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 600 }}>
                    🪝 自动化生命周期 Hooks
                  </h2>
                  <div style={{ fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))" }}>
                    在工具执行前/后、会话启停或压缩时触发自动化命令、代码格式化与通知。
                  </div>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button className="cds-inline-btn"
                    onClick={() => {
                      onClose();
                      onOpenHooksDialog?.(true);
                    }}
                    style={{
                      padding: "6px 12px",
                      fontSize: "12px",
                      borderRadius: "4px",
                      cursor: "pointer",
                      background: "var(--app-button-background, var(--vscode-button-background, #0e639c))",
                      color: "#fff",
                      border: "none",
                      fontWeight: 600,
                    }}
                  >
                    <span>➕ 添加新 Hook</span>
                  </button>
                  <button className="cds-inline-btn"
                    onClick={() => {
                      onClose();
                      onOpenHooksDialog?.(false);
                    }}
                    style={{
                      padding: "6px 12px",
                      fontSize: "12px",
                      borderRadius: "4px",
                      cursor: "pointer",
                      background: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground, #3a3d41))",
                      color: "var(--app-secondary-button-foreground, var(--vscode-button-secondaryForeground, #fff))",
                      border: "none",
                      fontWeight: 500,
                    }}
                  >
                    <span>管理详细配置 →</span>
                  </button>
                </div>
              </div>

              <SectionTitle title="生命周期事件通俗导引" />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginBottom: "16px" }}>
                {[
                  { name: "PreToolUse", zh: "🛠️ 工具执行前", desc: "命令或代码执行前拦截，可用于高危命令安全阻断或确认" },
                  { name: "PostToolUse", zh: "✅ 工具执行后", desc: "操作执行完成后触发，常用于代码自动格式化或构建检查" },
                  { name: "SessionStart", zh: "🚀 会话启动时", desc: "新对话开始时运行，用于拉取环境信息或准备工作区" },
                  { name: "SessionEnd", zh: "🏁 会话结束时", desc: "对话归档或终止时触发清理与日志归档" },
                  { name: "StopPoint", zh: "🛑 断点停顿", desc: "智能体需要等待用户输入或结束当前回合时推送系统通知" },
                  { name: "Notification", zh: "🔔 系统通知", desc: "捕获重要阶段通知并联动系统或外部 Webhook" },
                ].map((ev) => (
                  <div
                    key={ev.name}
                    style={{
                      padding: "10px 12px",
                      borderRadius: "6px",
                      background: "var(--app-tool-background, var(--vscode-editor-inactiveSelectionBackground, rgba(255,255,255,0.03)))",
                      border: "1px solid var(--app-primary-border-color, var(--vscode-widget-border, rgba(255,255,255,0.08)))",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontWeight: 600, fontSize: "13px" }}>{ev.zh}</span>
                      <code style={{ fontSize: "10px", opacity: 0.6 }}>{ev.name}</code>
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))", marginTop: "4px" }}>
                      {ev.desc}
                    </div>
                  </div>
                ))}
              </div>

              <SectionTitle title="常用场景模板" />
              <SettingRow
                title="🛡️ 高危命令安全拦截 (PreToolUse)"
                description="在 Bash 执行 rm -rf /、mkfs、dd 等不可逆破坏性命令前自动终止并报警"
              >
                <div style={{ fontSize: "11px", opacity: 0.8 }}>开箱即用</div>
              </SettingRow>

              <SettingRow
                title="🎨 代码变更后自动格式化 (PostToolUse)"
                description="智能体修改任何工程文件后，静默调用 Prettier / ESLint 执行规范对齐"
              >
                <div style={{ fontSize: "11px", opacity: 0.8 }}>开箱即用</div>
              </SettingRow>

              <SettingRow
                title="🔔 任务完成系统桌面通知 (StopPoint)"
                description="耗时较长的大型重构或任务在后台结束时，向 macOS / Windows 桌面推送通知"
              >
                <div style={{ fontSize: "11px", opacity: 0.8 }}>开箱即用</div>
              </SettingRow>
            </div>
          )}

          {activeTab === "memory" && (
            <div>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 600 }}>
                🧠 规则与项目记忆 (Rules & Memory)
              </h2>
              <div style={{ fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))", marginBottom: "16px" }}>
                管理 Claude 对当前工程的永久规则理解与知识记忆库。
              </div>

              <SectionTitle title="项目指南文件" />
              <SettingRow
                title="项目指导原则 (CLAUDE.md)"
                description="工程根目录的标准架构指南与编码约定，智能体在每次会话启动时优先阅读"
              >
                <button className="cds-inline-btn"
                  onClick={() => {
                    onClose();
                    onOpenMemoryDialog?.("instructions");
                  }}
                  style={{
                    padding: "4px 10px",
                    fontSize: "12px",
                    borderRadius: "4px",
                    cursor: "pointer",
                    background: "var(--app-button-background, var(--vscode-button-background, #0e639c))",
                    color: "#fff",
                    border: "none",
                  }}
                >
                  查看与编辑 →
                </button>
              </SettingRow>

              <SectionTitle title="长效记忆库" />
              <SettingRow
                title="工程记忆索引 (MEMORY.md)"
                description="跨会话持久化的项目背景知识、调试踩坑经验与偏好备忘录"
              >
                <button className="cds-inline-btn"
                  onClick={() => {
                    onClose();
                    onOpenMemoryDialog?.("memory");
                  }}
                  style={{
                    padding: "4px 10px",
                    fontSize: "12px",
                    borderRadius: "4px",
                    cursor: "pointer",
                    background: "var(--app-button-background, var(--vscode-button-background, #0e639c))",
                    color: "#fff",
                    border: "none",
                  }}
                >
                  管理项目记忆 →
                </button>
              </SettingRow>
            </div>
          )}

          {activeTab === "commands" && (
            <div>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 600 }}>
                ⌨️ 技能与快捷斜杠命令 (Skills & Slash Commands)
              </h2>
              <div style={{ fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))", marginBottom: "16px" }}>
                在聊天输入框以 / 开头即可快捷调出核心交互技能与控制面板。
              </div>

              <SectionTitle title="常用快捷命令" />
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {[
                  { cmd: "/settings", title: "打开设置中心", desc: "唤起 Antigravity / Trae CN 统一设置管理界面" },
                  { cmd: "/plan", title: "规划模式 (Plan Mode)", desc: "开启只读规划模式，审阅多步骤设计方案后再执行" },
                  { cmd: "/context", title: "上下文用量透视", desc: "直观展示当前对话的 Token 占用分布与额度分析" },
                  { cmd: "/rewind", title: "代码时光机回滚", desc: "将工程文件变更与对话状态精准撤销至指定历史检查点" },
                  { cmd: "/status", title: "系统与连接诊断", desc: "查看当前会话 ID、后端引擎、账号订阅与模型信息" },
                  { cmd: "/export", title: "导出完整对话", desc: "复制完整对话记录为 Markdown 纯文本或保存到文件" },
                ].map((c) => (
                  <SettingRow key={c.cmd} title={c.title} description={c.desc}>
                    <code
                      style={{
                        padding: "3px 8px",
                        borderRadius: "4px",
                        background: "var(--app-badge-background, var(--vscode-badge-background, #2b313c))",
                        color: "var(--app-badge-foreground, var(--vscode-badge-foreground, #fff))",
                        fontWeight: 600,
                        fontSize: "12px",
                      }}
                    >
                      {c.cmd}
                    </code>
                  </SettingRow>
                ))}
              </div>
            </div>
          )}

          {activeTab === "plugins" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
                <div>
                  <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 600 }}>
                    🧩 插件与市场管理 (Plugins)
                  </h2>
                  <div style={{ fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))" }}>
                    浏览、安装或停用来自官方和第三方市场的扩展插件。
                  </div>
                </div>
                <button className="cds-inline-btn"
                  onClick={() => {
                    onClose();
                    onOpenPluginsDialog?.();
                  }}
                  style={{
                    padding: "6px 12px",
                    fontSize: "12px",
                    borderRadius: "4px",
                    cursor: "pointer",
                    background: "var(--app-button-background, var(--vscode-button-background, #0e639c))",
                    color: "#fff",
                    border: "none",
                    fontWeight: 600,
                  }}
                >
                  进入完整市场 →
                </button>
              </div>

              <SettingRow
                title="插件生态与自动更新"
                description="支持在工程中共享配置，也可以在个人环境中全局启用"
              >
                <span style={{ fontSize: "11px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))" }}>
                  已激活
                </span>
              </SettingRow>
            </div>
          )}

          {activeTab === "about" && (
            <div>
              <h2 style={{ margin: "0 0 4px 0", fontSize: "18px", fontWeight: 600 }}>
                ℹ️ 关于 Gode Code (Obsidian Gold Edition)
              </h2>
              <div style={{ fontSize: "12px", color: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))", marginBottom: "16px" }}>
                逆向还原高保真版 · 1:1 语义对齐 · 原生 Antigravity / Trae 体验增强
              </div>

              <SectionTitle title="版本与架构" />
              <SettingRow title="扩展版本" description="gode-code">
                <span style={{ fontSize: "12px", fontWeight: 600 }}>v2.1.317</span>
              </SettingRow>
              <SettingRow title="宿主环境" description="Antigravity IDE / VSCode 兼容内核">
                <span style={{ fontSize: "12px" }}>macOS (arm64)</span>
              </SettingRow>
              <SettingRow title="UI 本地化引擎" description="无损 DOM 拦截自愈翻译体系">
                <span style={{ fontSize: "12px", color: "#4ade80" }}>● 1860+ 词条运行中</span>
              </SettingRow>
              <SettingRow title="设置体系" description="Antigravity / Trae CN 风格统一控制台">
                <span style={{ fontSize: "12px", color: "#38bdf8" }}>● 已集成</span>
              </SettingRow>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
