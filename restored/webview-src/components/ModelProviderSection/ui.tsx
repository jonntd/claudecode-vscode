// 有意添加(非原版):供应商管理 UI 薄原语(对应 ZCodium @/components/ui/* 家族;
// 内联样式 + --vscode-* 变量,零新 CSS 类,不触碰 index.css 管线)。
import type React from "react";

export const COLORS = {
  border: "var(--app-primary-border-color, var(--vscode-panel-border, rgba(128,128,128,.35)))",
  inputBg: "var(--app-input-background, var(--vscode-input-background))",
  inputFg: "var(--app-input-foreground, var(--vscode-input-foreground))",
  inputBorder: "var(--app-input-border, var(--vscode-input-border, transparent))",
  inputPlaceholder: "var(--app-input-placeholder-foreground, var(--vscode-input-placeholderForeground))",
  buttonBg: "var(--app-button-background, var(--vscode-button-background))",
  buttonFg: "var(--app-button-foreground, var(--vscode-button-foreground))",
  buttonHover: "var(--app-button-hover-background, var(--vscode-button-hoverBackground))",
  secondaryBg: "var(--app-secondary-button-background, var(--vscode-button-secondaryBackground))",
  secondaryFg: "var(--app-secondary-button-foreground, var(--vscode-button-secondaryForeground))",
  secondaryHover: "var(--app-secondary-button-hover-background, var(--vscode-button-secondaryHoverBackground))",
  fg: "var(--app-primary-foreground, var(--vscode-foreground))",
  fgMuted: "var(--app-secondary-foreground, var(--vscode-descriptionForeground))",
  error: "var(--app-error-foreground, var(--vscode-errorForeground))",
  warning: "var(--app-warning-foreground, var(--vscode-editorWarning-foreground, var(--vscode-errorForeground)))",
  ok: "var(--app-success-foreground, var(--vscode-testing-iconPassed, var(--vscode-charts-green)))",
  listHover: "var(--app-list-hover-background, var(--vscode-list-hoverBackground))",
  listActive: "var(--app-list-active-background, var(--vscode-list-activeSelectionBackground))",
  listActiveFg: "var(--app-list-active-foreground, var(--vscode-list-activeSelectionForeground))",
  focusBorder: "var(--app-input-active-border, var(--vscode-focusBorder))",
  badgeBg: "var(--app-badge-background, var(--vscode-badge-background))",
  badgeFg: "var(--app-badge-foreground, var(--vscode-badge-foreground))",
} as const;

export function TextField(props: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  width?: string | number;
  ariaLabel?: string;
}): React.ReactNode {
  return (
    <input
      type={props.type ?? "text"}
      value={props.value}
      placeholder={props.placeholder}
      disabled={props.disabled}
      aria-label={props.ariaLabel}
      onChange={(event) => props.onChange(event.target.value)}
      style={{
        width: props.width ?? "100%",
        boxSizing: "border-box",
        padding: "5px 10px",
        fontSize: "12px",
        fontFamily: props.type === "password" || !props.type ? "inherit" : "var(--vscode-editor-font-family, monospace)",
        background: COLORS.inputBg,
        color: props.value ? COLORS.inputFg : COLORS.inputPlaceholder,
        border: `1px solid ${COLORS.inputBorder}`,
        borderRadius: 6,
        outline: "none",
      }}
    />
  );
}

export function TextArea(props: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  mono?: boolean;
}): React.ReactNode {
  return (
    <textarea
      value={props.value}
      rows={props.rows ?? 3}
      placeholder={props.placeholder}
      onChange={(event) => props.onChange(event.target.value)}
      style={{
        width: "100%",
        boxSizing: "border-box",
        padding: "5px 10px",
        fontSize: "11px",
        fontFamily: props.mono === false ? "inherit" : "var(--vscode-editor-font-family, monospace)",
        background: COLORS.inputBg,
        color: COLORS.inputFg,
        border: `1px solid ${COLORS.inputBorder}`,
        borderRadius: 6,
        resize: "vertical",
      }}
    />
  );
}

export function Select(props: {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  disabled?: boolean;
  ariaLabel?: string;
}): React.ReactNode {
  return (
    <select
      value={props.value}
      disabled={props.disabled}
      aria-label={props.ariaLabel}
      onChange={(event) => props.onChange(event.target.value)}
      style={{
        width: "100%",
        padding: "5px 10px",
        fontSize: "12px",
        background: COLORS.inputBg,
        color: COLORS.inputFg,
        border: `1px solid ${COLORS.inputBorder}`,
        borderRadius: 6,
      }}
    >
      {props.options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle(props: {
  checked: boolean;
  onChange?: (checked: boolean) => void;
  label?: string | React.ReactNode;
  disabled?: boolean;
}): React.ReactNode {
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: props.disabled ? "default" : "pointer", fontSize: 12, color: COLORS.fg }}>
      <input
        type="checkbox"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(event) => props.onChange?.(event.target.checked)}
        style={{ accentColor: COLORS.buttonBg, margin: 0 }}
      />
      {props.label}
    </label>
  );
}

export function ActionButton(props: {
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
  title?: string;
}): React.ReactNode {
  const variant = props.variant ?? "secondary";
  const background = variant === "primary" ? COLORS.buttonBg : variant === "danger" ? "transparent" : COLORS.secondaryBg;
  const color = variant === "primary" ? COLORS.buttonFg : variant === "danger" ? COLORS.error : COLORS.secondaryFg;
  return (
    <button
      type="button"
      title={props.title}
      disabled={props.disabled}
      onClick={props.onClick}
      style={{
        padding: "5px 12px",
        fontSize: 12,
        fontWeight: 500,
        background,
        color,
        border: variant === "danger" ? `1px solid ${COLORS.error}` : "1px solid transparent",
        borderRadius: 6,
        cursor: props.disabled ? "default" : "pointer",
        opacity: props.disabled ? 0.6 : 1,
        whiteSpace: "nowrap",
        flexShrink: 0,
        boxSizing: "border-box",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onMouseEnter={(event) => {
        if (props.disabled) return;
        event.currentTarget.style.background =
          variant === "primary" ? COLORS.buttonHover : variant === "danger" ? "transparent" : COLORS.secondaryHover;
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.background = background;
      }}
    >
      {props.children}
    </button>
  );
}

/** 紧凑型图标按钮(用于列表行内工具栏:固定宽高、无冗余外扩 padding、hover 微高亮)。 */
export function IconButton(props: {
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  variant?: "secondary" | "danger";
  title?: string;
  size?: number;
}): React.ReactNode {
  const size = props.size ?? 24;
  const variant = props.variant ?? "secondary";
  const color = variant === "danger" ? COLORS.error : COLORS.fg;
  return (
    <button
      type="button"
      title={props.title}
      disabled={props.disabled}
      onClick={props.onClick}
      style={{
        width: size,
        height: size,
        padding: 0,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 12,
        background: "transparent",
        color,
        border: "1px solid transparent",
        borderRadius: 6,
        cursor: props.disabled ? "default" : "pointer",
        opacity: props.disabled ? 0.4 : 0.85,
        flexShrink: 0,
        boxSizing: "border-box",
        transition: "background .1s, opacity .1s",
      }}
      onMouseEnter={(event) => {
        if (props.disabled) return;
        event.currentTarget.style.opacity = "1";
        event.currentTarget.style.background = COLORS.listHover;
        if (variant === "danger") event.currentTarget.style.color = COLORS.error;
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.opacity = props.disabled ? "0.4" : "0.85";
        event.currentTarget.style.background = "transparent";
      }}
    >
      {props.children}
    </button>
  );
}

/** iOS 式开关(照 ZCodium 详情头启用开关形态;纯 CSS,无依赖)。 */
export function Switch(props: {
  checked: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}): React.ReactNode {
  const track = props.checked ? COLORS.buttonBg : "var(--app-input-border, var(--vscode-input-border, #555a))";
  return (
    <button className="cds-inline-btn"
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.ariaLabel}
      disabled={props.disabled}
      onClick={() => props.onChange?.(!props.checked)}
      style={{
        width: 34,
        height: 18,
        borderRadius: 999,
        border: "none",
        padding: 0,
        position: "relative",
        background: track,
        cursor: props.disabled ? "default" : "pointer",
        opacity: props.disabled ? 0.6 : 1,
        flexShrink: 0,
        transition: "background .12s",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 2,
          left: props.checked ? 18 : 2,
          width: 14,
          height: 14,
          borderRadius: 999,
          background: "#fff",
          boxShadow: "0 1px 2px rgba(0,0,0,.25)",
          transition: "left .12s",
        }}
      />
    </button>
  );
}

/** 箱体图标(lucide box 同形,手绘 SVG 立方体轮廓)。 */
export function PackageIcon(props: { size?: number }): React.ReactNode {
  const size = props.size ?? 16;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      style={{ flexShrink: 0 }}
    >
      <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5v-7Z" />
      <path d="M3 8.5 12 13.5l9-5" />
      <path d="M12 13.5V21" />
    </svg>
  );
}

export function FieldRow(props: { label: string; children: React.ReactNode; hint?: string }): React.ReactNode {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 12, color: COLORS.fgMuted, marginBottom: 6 }}>{props.label}</div>
      {props.children}
      {props.hint ? <div style={{ fontSize: 10, color: COLORS.fgMuted, marginTop: 4 }}>{props.hint}</div> : undefined}
    </div>
  );
}

export function Badge(props: { children: React.ReactNode; tone?: "default" | "active" | "error" | "muted" }): React.ReactNode {
  const tone = props.tone ?? "default";
  const bg =
    tone === "active"
      ? "var(--app-badge-background, var(--vscode-badge-background))"
      : tone === "error"
        ? COLORS.error
        : tone === "muted"
          ? "rgba(128,128,128,.18)"
          : COLORS.badgeBg;
  const color =
    tone === "active"
      ? COLORS.badgeFg
      : tone === "error"
        ? COLORS.badgeFg
        : tone === "muted"
          ? COLORS.fgMuted
          : COLORS.badgeFg;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "1px 6px",
        fontSize: 10,
        fontWeight: 600,
        letterSpacing: ".02em",
        borderRadius: 6,
        whiteSpace: "nowrap",
        flexShrink: 0,
        background: bg,
        color,
        boxSizing: "border-box",
      }}
    >
      {props.children}
    </span>
  );
}

export function OverlayDialog(props: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
}): React.ReactNode {
  return (
    <div
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
    >
      <div
        role="dialog"
        aria-label={props.title}
        style={{
          width: props.width ?? 520,
          maxWidth: "92%",
          maxHeight: "86%",
          display: "flex",
          flexDirection: "column",
          background: "var(--vscode-editorWidget-background)",
          color: COLORS.fg,
          border: "1px solid var(--app-primary-border-color, var(--vscode-widget-border, var(--vscode-panel-border, rgba(128,128,128,.35))))",
          borderRadius: 8,
          boxShadow: "0 8px 24px rgba(0,0,0,.35)",
        }}
      >
        <div
          style={{
            padding: "12px 16px",
            fontSize: 13,
            fontWeight: 600,
            borderBottom: `1px solid ${COLORS.border}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          {props.title}
          <IconButton onClick={props.onClose} title="Close">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </IconButton>
        </div>
        <div style={{ padding: "14px 16px", overflowY: "auto", flex: 1 }}>{props.children}</div>
        {props.footer ? (
          <div
            style={{
              padding: "10px 16px",
              borderTop: `1px solid ${COLORS.border}`,
              display: "flex",
              justifyContent: "flex-end",
              gap: 8,
            }}
          >
            {props.footer}
          </div>
        ) : undefined}
      </div>
    </div>
  );
}
