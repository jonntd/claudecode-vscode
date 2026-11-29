/**
 * RepoMismatchDialog —— 仓库属主不匹配对话框(1:1 转写)。
 *
 * 原版符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   sLt @273193-273298 —— 本组件主体。
 *   Pb @273166-273184 —— 对话框单选项按钮。依赖清单标 [] 但 sLt 代码确需它;
 *     全文共 9 处使用(273270/273278/273285 + 308492/308501/308508/308586/308626/308665),
 *     按并行转写规则一并转写并导出(见 OptionButton),集成时去重。
 *   U7 @273185-273192 —— 本组件样式模块(W2z5EA);gA @273159-273165 —— Pb 样式模块
 *     (D4SU-A)。两者已还原为 webview-src/styles.ts 的 stylesW2z5EA(:1026) /
 *     stylesD4SUA(:1105),6+5 个键与哈希逐字一致,直接 import,不再内联。
 *   _5 @255632 —— 焦点陷阱 hook,真身在 webview-src/overlay.ts(useFocusTrap,
 *     overlay.ts:159);sLt 只传 ref 单参,initialFocus 缺省。
 *   B/G/Z/nc = useState/useRef/useEffect/useId(index.pretty.js:181/178/160/163)。
 *   m/k = react-jsx automatic runtime 的 jsx/jsxs,转写为 JSX 字面。
 *   Ae() @273299-273301 = React 模块 init 样板(全文 199 处),非组件语义,不转写。
 *
 * 原版引用点:309451 m(sLt, { repoOwner: _.owner, repoName: _.name, onOpenFolder,
 *   onContinueHere, onCancel }) —— teleport 仓库属主不匹配时挂出;三个回调由宿主
 *   侧先上报 "teleport_repo_mismatch_result" 再执行动作。
 *   任务注 build@241825 在原压缩文件位于 Monaco diff 逻辑区,与 sLt 无对应,
 *   以实际引用行 309451 为准(同 LearnClaudeCodeIcon.tsx 的处理)。
 *
 * 逐字对齐说明:
 *   - 键盘分支顺序原样保留:Escape → "焦点在对话框内 BUTTON 上的 Enter 守卫
 *     (直接 return,不 preventDefault,原版字面行为)" → 数字键 1/2/3 → 方向键 → Enter。
 *   - onClick: () => void n() 的 void 运算符原样保留(openFolder 是异步调用)。
 *   - optionPrimary/optionSelected 三元与模板串尾随空格原样保留(未选中时
 *     className 以空格结尾)。
 */

import { useEffect, useId, useRef, useState } from "react";
import type { FocusEventHandler, MouseEventHandler, ReactElement } from "react";

import { stylesD4SUA, stylesW2z5EA } from "../../styles";
import { useFocusTrap } from "../../overlay";

/** 原 U7 @273185(W2z5EA)—— 真身 webview-src/styles.ts:1026 stylesW2z5EA */
const U7 = stylesW2z5EA;
/** 原 gA @273159(D4SU-A)—— 真身 webview-src/styles.ts:1105 stylesD4SUA */
const gA = stylesD4SUA;
/** 原 _5 @255632 —— 真身 webview-src/overlay.ts useFocusTrap */
const _5 = useFocusTrap;

export interface OptionButtonProps {
  optionKey: string;
  label: string;
  isSelected: boolean;
  isPrimary?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  onFocus?: FocusEventHandler<HTMLButtonElement>;
}

// 与 recovered/OptionButton.tsx 可能重复,集成时去重
/** 原 Pb @273166-273184 —— 对话框单选项按钮(数字键徽标 + 文案,整行可点) */
export function OptionButton({
  optionKey,
  label,
  isSelected,
  isPrimary,
  onClick,
  onFocus,
}: OptionButtonProps): ReactElement {
  return (
    <button
      className={`${gA.optionButton} ${isSelected ? (isPrimary ? gA.optionPrimary : gA.optionSelected) : ""}`}
      data-option-key={optionKey}
      onClick={onClick}
      onFocus={onFocus}
    >
      <span className={gA.optionKey}>{optionKey}</span>
      <span className={gA.optionLabel}>{label}</span>
    </button>
  );
}

export interface RepoMismatchDialogProps {
  repoOwner: string;
  repoName: string;
  onOpenFolder: () => void;
  onContinueHere: () => void;
  onCancel: () => void;
}

/** 原 sLt @273193-273298 —— 仓库属主不匹配对话框 */
export function RepoMismatchDialog({
  repoOwner,
  repoName,
  onOpenFolder,
  onContinueHere,
  onCancel,
}: RepoMismatchDialogProps): ReactElement {
  const [selectedKey, setSelectedKey] = useState("1"); // 原 r/s = B("1") @273200
  const titleId = useId(); // 原 a = nc() @273201
  const dialogRef = useRef<HTMLDivElement | null>(null); // 原 l = G(null) @273202
  const { trapTab } = _5(dialogRef); // 原 { trapTab: c } = _5(l) @273203

  /** 原 d @273204-273209 —— 选中,且焦点在对话框内 BUTTON 上时移焦点到对应选项 */
  function selectAndFocus(key: string): void {
    setSelectedKey(key);
    const active = document.activeElement;
    if (active?.tagName === "BUTTON" && dialogRef.current?.contains(active))
      (dialogRef.current.querySelector(`[data-option-key="${key}"]`) as HTMLElement | null)?.focus();
  }

  useEffect(() => {
    // 原 u @273212 —— window 级 keydown;依赖数组 [r, n, i, o] 原样
    function handleWindowKeydown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
        return;
      }
      if (
        event.key === "Enter" &&
        document.activeElement?.tagName === "BUTTON" &&
        dialogRef.current?.contains(document.activeElement)
      )
        return;
      if (event.key === "1") {
        event.preventDefault();
        onOpenFolder();
      } else if (event.key === "2") {
        event.preventDefault();
        onContinueHere();
      } else if (event.key === "3") {
        event.preventDefault();
        onCancel();
      } else if (event.key === "ArrowDown")
        selectAndFocus(selectedKey === "1" ? "2" : selectedKey === "2" ? "3" : "1");
      else if (event.key === "ArrowUp")
        selectAndFocus(selectedKey === "3" ? "2" : selectedKey === "2" ? "1" : "3");
      else if (event.key === "Enter") {
        event.preventDefault();
        if (selectedKey === "1") onOpenFolder();
        else if (selectedKey === "2") onContinueHere();
        else onCancel();
      }
    }
    window.addEventListener("keydown", handleWindowKeydown);
    return () => window.removeEventListener("keydown", handleWindowKeydown);
  }, [selectedKey, onOpenFolder, onContinueHere, onCancel]);

  return (
    <div className={U7.overlay} onClick={onCancel}>
      <div
        ref={dialogRef}
        className={U7.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={trapTab}
      >
        <h3 id={titleId} className={U7.title}>
          Different repository
        </h3>
        <p className={U7.description}>
          This session was created in{" "}
          <code className={U7.repoPill}>
            {repoOwner}/{repoName}
          </code>
          . Open that folder first, or continue in the current workspace.
        </p>
        <div className={U7.options}>
          <OptionButton
            optionKey="1"
            label="Open folder…"
            isSelected={selectedKey === "1"}
            isPrimary={true}
            onClick={() => void onOpenFolder()}
            onFocus={() => setSelectedKey("1")}
          />
          <OptionButton
            optionKey="2"
            label="Continue here"
            isSelected={selectedKey === "2"}
            onClick={onContinueHere}
            onFocus={() => setSelectedKey("2")}
          />
          <OptionButton
            optionKey="3"
            label="Cancel"
            isSelected={selectedKey === "3"}
            onClick={onCancel}
            onFocus={() => setSelectedKey("3")}
          />
        </div>
      </div>
    </div>
  );
}
