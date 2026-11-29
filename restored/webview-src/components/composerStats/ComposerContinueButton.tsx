import { memo, useCallback } from "react";

export function ChevronsRightIcon() {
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
      <polyline points="13 17 18 12 13 7" />
      <polyline points="6 17 11 12 6 7" />
    </svg>
  );
}

export interface ComposerContinueButtonProps {
  draftText?: string;
  onReplaceDraft?: (text: string) => void;
  onSubmit?: (text?: string) => void;
  disabled?: boolean;
}

function ComposerContinueButtonImpl({
  draftText = "",
  onReplaceDraft,
  onSubmit,
  disabled = false,
}: ComposerContinueButtonProps) {
  const handleClick = useCallback(() => {
    const trimmed = draftText.trim();
    const nextText = trimmed ? `${trimmed} 继续` : "继续";
    if (onReplaceDraft) {
      onReplaceDraft(nextText);
    }
    if (onSubmit) {
      onSubmit(nextText);
    }
  }, [draftText, onReplaceDraft, onSubmit]);

  return (
    <button
      type="button"
      className="composer-action-btn"
      title="快速继续"
      aria-label="快速继续"
      disabled={disabled}
      onClick={handleClick}
    >
      <ChevronsRightIcon />
    </button>
  );
}

export const ComposerContinueButton = memo(ComposerContinueButtonImpl);

