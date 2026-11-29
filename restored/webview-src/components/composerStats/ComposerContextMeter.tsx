import { useState, useRef, useEffect } from "react";

/** Ring geometry: 14px viewBox, 2px stroke, radius 5.5 */
const RADIUS = 5.5;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function formatTokens(value: number): string {
  if (value < 1_000) return String(value);
  if (value < 1_000_000) return `${(value / 1_000).toFixed(1)}K`;
  return `${(value / 1_000_000).toFixed(1)}M`;
}

export function ComposerContextMeter({
  usedTokens = 0,
  contextWindow = 200_000,
}: {
  usedTokens?: number;
  contextWindow?: number;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  // 三档语义色走 --app-* 抽象层:官方默认那支是 IDE 的 progressBar 蓝
  // (--vscode-progressBar-background),暖色画布上是一道冷色弧;
  // 与努力度滑条同源,默认档用陶土橙。
  const getMeterColor = (pct: number): string =>
    pct >= 90
      ? "var(--app-error-foreground, var(--vscode-errorForeground, #e06c75))"
      : pct >= 75
        ? "var(--app-warning-accent, var(--vscode-editorWarning-foreground, #e5c07b))"
        : "var(--app-claude-orange, var(--vscode-progressBar-background, #3b82f6))";

  const maxTokens = contextWindow > 0 ? contextWindow : 200_000;
  const percent = Math.min(100, Math.max(0, Math.round((usedTokens / maxTokens) * 100)));
  const offset = CIRCUMFERENCE - (percent / 100) * CIRCUMFERENCE;

  // 点击外部关闭弹窗
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        flex: "none",
      }}
    >
      <button
        type="button"
        className="composer-stats-trigger"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        title={`上下文占用：${percent}% (${formatTokens(usedTokens)} / ${formatTokens(maxTokens)})`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "5px",
          padding: "1px 6px",
          border: "none",
          borderRadius: "4px",
          background: "transparent",
          color: "inherit",
          font: "inherit",
          fontSize: "11px",
          cursor: "pointer",
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          style={{ transform: "rotate(-90deg)", flex: "none" }}
          aria-hidden="true"
        >
          <circle
            cx="7"
            cy="7"
            r={RADIUS}
            fill="none"
            stroke="var(--app-primary-border-color, var(--vscode-editorWidget-border, rgba(128, 128, 128, 0.3)))"
            strokeWidth="2"
          />
          <circle
            cx="7"
            cy="7"
            r={RADIUS}
            fill="none"
            stroke={getMeterColor(percent)}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 0.25s ease, stroke 0.2s ease" }}
          />
        </svg>
        <span>{percent}%</span>
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            bottom: "calc(100% + 8px)",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 1000,
            minWidth: "180px",
            padding: "8px 10px",
            borderRadius: "6px",
            background: "var(--vscode-editorWidget-background, #252526)",
            border: "1px solid var(--vscode-editorWidget-border, #454545)",
            boxShadow: "0 4px 12px rgba(0, 0, 0, 0.3)",
            color: "var(--vscode-foreground, #cccccc)",
            fontSize: "11px",
            whiteSpace: "nowrap",
            pointerEvents: "auto",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", marginBottom: "4px" }}>
            <span style={{ fontWeight: 600 }}>上下文已用 {percent}%</span>
            <span>{formatTokens(usedTokens)} / {formatTokens(maxTokens)}</span>
          </div>
          <div
            style={{
              width: "100%",
              height: "4px",
              background: "rgba(128, 128, 128, 0.2)",
              borderRadius: "2px",
              marginTop: "6px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${percent}%`,
                height: "100%",
                background: getMeterColor(percent),
                borderRadius: "2px",
                transition: "width 0.2s ease, background-color 0.2s ease",
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
