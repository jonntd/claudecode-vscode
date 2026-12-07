import { memo, useCallback, useState, useRef } from "react";

export function SparklesIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
      <path d="M5 3v4" />
      <path d="M19 17v4" />
      <path d="M3 5h4" />
      <path d="M17 19h4" />
    </svg>
  );
}

export function LoaderIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

export interface ComposerEnhanceButtonProps {
  draftText?: string;
  onReplaceDraft?: (text: string) => void;
  onEnhance?: (text: string) => Promise<string | null | undefined>;
  disabled?: boolean;
}

function ComposerEnhanceButtonImpl({
  draftText = "",
  onReplaceDraft,
  onEnhance,
  disabled = false,
}: ComposerEnhanceButtonProps) {
  const [running, setRunning] = useState(false);
  const lastRunRef = useRef(0);

  const handleClick = useCallback(async () => {
    if (running || !onEnhance) return;
    const trimmed = draftText.trim();
    if (!trimmed) {
      return;
    }

    // 冷却时间戳必须在判空之后写:先盖戳再判空的话,空草稿点一下(本就无反应)会白吃 1 秒冷却,
    // 紧接着的有效点击也毫无反应。
    const now = Date.now();
    if (now - lastRunRef.current < 1000) return;
    lastRunRef.current = now;

    setRunning(true);
    try {
      const result = await onEnhance(trimmed);
      if (result && result.trim() && onReplaceDraft) {
        onReplaceDraft(result.trim());
      }
    } catch (err) {
      console.error("[ComposerEnhanceButton] Enhance failed:", err);
    } finally {
      setRunning(false);
    }
  }, [draftText, onEnhance, onReplaceDraft, running]);

  return (
    <button
      type="button"
      className="composer-action-btn composer-enhance-btn"
      title="提示词增强（优化提示词）"
      aria-label="提示词增强"
      aria-busy={running || undefined}
      data-running={running ? "true" : undefined}
      disabled={disabled || running}
      onClick={handleClick}
    >
      {running ? (
        <span className="composer-enhance-spinner">
          <LoaderIcon />
        </span>
      ) : (
        <SparklesIcon />
      )}
    </button>
  );
}

export const ComposerEnhanceButton = memo(ComposerEnhanceButtonImpl);
