import { memo } from "react";
import { formatCacheHitPercent } from "./cacheHitPercent";
import { formatTokensPerSecond } from "./turnStats";
import { ComposerContextMeter } from "./ComposerContextMeter";

function GaugeIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: "inline-block", flex: "none" }}
      aria-hidden="true"
    >
      <path d="m12 14 4-4" />
      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
    </svg>
  );
}

function DatabaseIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: "inline-block", flex: "none" }}
      aria-hidden="true"
    >
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5V19A9 3 0 0 0 21 19V5" />
      <path d="M3 12A9 3 0 0 0 21 12" />
    </svg>
  );
}

export interface ComposerStatsProps {
  tps?: number | null;
  cacheReadTokens?: number;
  inputTokens?: number;
  totalTokens?: number;
  contextWindow?: number;
  hasMessages?: boolean;
}

function ComposerStatsRowImpl({
  tps,
  cacheReadTokens = 0,
  inputTokens = 0,
  totalTokens = 0,
  contextWindow = 200_000,
  hasMessages = false,
}: ComposerStatsProps) {
  // 遵循 ZCodium spec §5：草稿空态（尚未发出第一条消息）整行强制退场，不占任何空间
  if (!hasMessages && totalTokens === 0 && inputTokens === 0) {
    return null;
  }

  // 速度格式化（无有效测速时不伪造 "1"，显示 "--"）
  const displayTps = tps != null && tps > 0 ? formatTokensPerSecond(tps) : "--";

  // 缓存命中率格式化：整数优先；非零命中但四舍五入为 0% 时保留 1 位小数，避免误显 0%
  const intCacheHit = formatCacheHitPercent(cacheReadTokens, inputTokens, 0);
  let cacheHit = intCacheHit ?? "0";
  if (cacheReadTokens > 0 && cacheHit === "0") {
    const decCacheHit = formatCacheHitPercent(cacheReadTokens, inputTokens, 1);
    cacheHit = decCacheHit && decCacheHit !== "0" ? decCacheHit : "<0.1";
  }

  return (
    <div
      className="cds-stats-row"
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        fontVariantNumeric: "tabular-nums",
        gap: "12px",
        width: "100%",
        boxSizing: "border-box",
        paddingTop: "6px",
        paddingBottom: "2px",
        fontSize: "11px",
        lineHeight: "18px",
        color: "var(--vscode-descriptionForeground, #888888)",
      }}
      data-composer-stats="true"
    >
      <span
        title="生成速度"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "5px",
          whiteSpace: "nowrap",
        }}
      >
        <GaugeIcon />
        <span>{displayTps} tok/s</span>
      </span>

      <span
        title="缓存命中率"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "5px",
          whiteSpace: "nowrap",
        }}
      >
        <DatabaseIcon />
        <span>缓存命中 {cacheHit}%</span>
      </span>

      <ComposerContextMeter
        usedTokens={totalTokens}
        contextWindow={contextWindow}
      />
    </div>
  );
}

export const ComposerStatsRow = memo(ComposerStatsRowImpl);
