/**
 * components/Composer.tsx —— 还原自 minified 组件 eNt。
 *
 * 原始符号：eNt
 * 来源：webview/index.pretty.js 行 287018-287391（含模块级辅助 XDt/QDt/JDt/Rs/Zae 于 286913-287017）
 * 功能：Output Styles 的 "Build a custom style" 分步向导对话框
 *       （name → description → instructions → save，共 4 步），通过
 *       createPortal(Jb) 挂载到 document.body。
 * 注：任务描述称其为 "Composer textarea"，但 eNt 实际是输出样式创建向导；
 *     源码中的 "TEXTAREA" 出现在 keydown 处理器里（textarea 内普通 Enter 换行，
 *     其余场景 Enter 提交进入下一步）。
 * CSS 模块哈希：
 *   Jl  → styles6c6QYQ（表单字段 stepCounter/field/label/textarea/help/problem/checkboxRow/checkboxHelp）
 *   ru  → stylesGCcFcA（样式列表 styleItem/activeStyleItem/styleLabel/checkIcon）
 *   X7  → stylesFIyPw（searchInput）
 *   Hu  → commandMenu（G8AMvA，modelContent/modelDescription）
 *   ou  → stylesf3sAzg（对话框容器 dialog/actions/primaryButton/secondaryButton）
 */

import { useEffect, useId, useRef, useState } from "react";
import type {
  ChangeEvent as ReactChangeEvent,
  KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  commandMenu as commandMenuStyles, // Hu  (G8AMvA)
  styles6c6QYQ as outputStyleFormStyles, // Jl  (6c6QYQ)
  stylesGCcFcA as styleListStyles, // ru  (GCcFcA)
  stylesFIyPw as searchInputStyles, // X7  (-FIyPw)
  stylesf3sAzg as dialogStyles, // ou  (f3sAzg)
} from "../styles";
import { CheckIcon, Checkbox, Dialog } from "./placeholders";

// ════════════════════════════════════════════════════════════════════
// 模块级常量与辅助函数（原始符号：Zae/TAn/RAn/AAn/XDt/QDt/JDt/Rs）
// ════════════════════════════════════════════════════════════════════

// Zae —— 向导步骤 key（顺序即步骤顺序）
const STEP_KEYS = ["name", "description", "instructions", "save"] as const;
type StepKey = (typeof STEP_KEYS)[number];
type SaveLevel = "project" | "user";

// TAn —— 文件名非法字符
const INVALID_FILENAME_CHARS = /[\\/:*?"<>|]/;
// RAn —— 控制字符
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
// AAn —— Windows 保留设备名
const RESERVED_DEVICE_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

type NameProblem = "empty" | "characters" | "taken" | null;

// XDt —— 校验样式名：空 → "empty"；非法字符/保留名/--- → "characters"；重名 → "taken"
function validateStyleName(name: string, existingStyles?: string[]): NameProblem {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "empty";
  if (
    INVALID_FILENAME_CHARS.test(trimmed) ||
    CONTROL_CHARS.test(trimmed) ||
    trimmed.startsWith(".") ||
    RESERVED_DEVICE_NAMES.test(trimmed) ||
    trimmed.includes("---")
  )
    return "characters";
  const lower = trimmed.toLowerCase();
  if (existingStyles?.some((existing) => existing.toLowerCase() === lower)) return "taken";
  return null;
}

// QDt —— 校验描述：不能包含 "---"（与 frontmatter fence 冲突）
function validateDescription(description: string): "fence" | null {
  return description.includes("---") ? "fence" : null;
}

// JDt —— 样式对应的 .md 文件名
function styleFileName(name: string): string {
  return `${name.trim()}.md`;
}

// Rs —— 向导文案表
const copy = {
  title: "Build a custom style",
  step: (current: number, total: number) => `Step ${current} of ${total}`,
  back: "Back",
  next: "Next",
  saveButton: "Save",
  replace: "Replace",
  done: "Done",
  name: {
    label: "Name",
    placeholder: "Diagrams first",
    help: "Shows in the Output styles menu and becomes the file name",
    problems: {
      empty: "Enter a name",
      taken: (name: string) => `${name} is already a style name. Choose another.`,
      characters: `A name can't contain / \\ : * ? " < > | or ---`,
    },
  },
  description: {
    label: "Description",
    placeholder: "Lead every explanation with a diagram",
    help: "Optional. One line about what the style does",
    fence: "A description can't contain ---",
  },
  instructions: {
    label: "Instructions",
    placeholder:
      "When explaining code, architecture, or data flow, start with a diagram, then explain in prose.",
    help: "Added to Claude's system prompt whenever this style is active",
    empty: "Enter the instructions",
    keepCodingInstructions: "Include the coding instructions",
    keepCodingInstructionsHelp:
      "Keeps the default coding instructions alongside your style. Turn off for styles that are not about writing code.",
  },
  save: {
    label: "Save to",
    project: { label: "Project", help: "This project only" },
    user: { label: "User", help: "All your projects" },
    switchNow: "Switch to this style now",
    exists: (name: string) => `A style file named ${name} already exists here.`,
    failed: (error: string) => `Couldn't save the style. ${error}`,
    savedWithoutReload:
      "Saved. The style will appear in the Output styles menu in new sessions.",
  },
};

// ════════════════════════════════════════════════════════════════════
// 组件
// ════════════════════════════════════════════════════════════════════

interface OutputStyleForm {
  name: string;
  description: string;
  instructions: string;
  keepCodingInstructions: boolean;
}

// 保存流程状态机
type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "exists" }
  | { kind: "failed"; message: string }
  | { kind: "savedWithoutReload" };

type CreateOutputStyleResult = {
  kind: "exists" | "saved";
  availableStyles?: string[];
};

// TODO: session API 的真实类型未知，这里按组件用到的成员宽松声明。
interface CreateOutputStyleSession {
  getOutputStyleLocations(): Promise<{ project: string; user: string }>;
  createOutputStyle(
    form: OutputStyleForm,
    level: SaveLevel,
    replace: boolean,
  ): Promise<CreateOutputStyleResult>;
  setOutputStyle(name: string): void;
  [key: string]: unknown;
}

// TODO: props 的真实类型未知，按使用方式宽松声明。
/**
 * 类型放宽 for ChatArea wiring：ChatArea 传入的 session 为 SessionStore
 * （无 getOutputStyleLocations/createOutputStyle/setOutputStyle 精确声明）、
 * existingStyles 为 unknown；此处放宽为 unknown，组件入口再窄化回精确形状
 * （仅类型层，运行时逻辑不变）。
 */
export interface CreateOutputStyleDialogProps {
  /** e —— 扩展会话 API */
  session: unknown;
  /** t —— 已存在的样式名列表（用于重名校验） */
  existingStyles?: unknown;
  /** n —— 关闭对话框 */
  onClose: () => void;
  /** i —— 保存成功回调 */
  onSaved: () => void;
  [key: string]: unknown;
}

export function CreateOutputStyleDialog({
  session: sessionUnknown,
  existingStyles: existingStylesUnknown,
  onClose,
  onSaved,
}: CreateOutputStyleDialogProps) {
  // 类型放宽 for ChatArea wiring：内部窄化回精确形状（仅类型断言，运行时逻辑不变）
  const session = sessionUnknown as CreateOutputStyleSession;
  const existingStyles = existingStylesUnknown as string[] | undefined;
  // o/r —— 当前步骤索引
  const [stepIndex, setStepIndex] = useState(0);
  // s/a —— 表单内容
  const [form, setForm] = useState<OutputStyleForm>({
    name: "",
    description: "",
    instructions: "",
    keepCodingInstructions: true,
  });
  // l/c —— 保存位置（project/user）
  const [saveLevel, setSaveLevel] = useState<SaveLevel>("project");
  // d/u —— 保存后立即切换到该样式
  const [switchNow, setSwitchNow] = useState(true);
  // h/p —— 是否已尝试进入下一步（控制校验提示显隐）
  const [attempted, setAttempted] = useState(false);
  // f/g —— 样式文件位置（project/user 目录），异步加载
  const [locations, setLocations] = useState<{ project: string; user: string } | null>(null);
  // y/b —— 保存流程状态
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });
  // _ —— name/description 输入框 ref
  const firstInputRef = useRef<HTMLInputElement | null>(null);
  // x —— instructions textarea ref
  const instructionsRef = useRef<HTMLTextAreaElement | null>(null);
  // w —— 当前选中保存位置的 radio ref
  const selectedRadioRef = useRef<HTMLDivElement | null>(null);
  // C —— 组件卸载标记（异步保存返回后不再 setState）
  const unmountedRef = useRef(false);
  // S —— useId 生成的 label/input 共享 id
  const fieldId = useId();
  // E —— 当前步骤 key
  const currentStep: StepKey = STEP_KEYS[stepIndex] ?? "name";
  // I —— 名字校验结果
  const nameProblem = validateStyleName(form.name, existingStyles);
  // L —— 描述校验结果
  const descriptionProblem = validateDescription(form.description);
  // R —— instructions 是否为空
  const instructionsEmpty = form.instructions.trim().length === 0;

  // 异步加载样式文件位置；组件卸载后丢弃结果
  useEffect(() => {
    let cancelled = false;
    session.getOutputStyleLocations().then(
      (locs) => {
        if (!cancelled) setLocations(locs);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [session]);

  // 记录卸载标记
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  // 步骤切换后自动聚焦：优先 name/description 输入框，其次 textarea，最后选中的 radio
  useEffect(() => {
    const timer = setTimeout(
      (a, b, c) => (a.current ?? b.current ?? c.current)?.focus(),
      0,
      firstInputRef,
      instructionsRef,
      selectedRadioRef,
    );
    return () => clearTimeout(timer);
  }, [currentStep]);

  // D —— 返回上一步
  function goBack() {
    setAttempted(false);
    setSaveState({ kind: "idle" });
    setStepIndex((prev) => Math.max(0, prev - 1));
  }

  // V —— 校验当前步骤，通过则进入下一步
  function goToNext() {
    if (
      (currentStep === "name" && nameProblem !== null) ||
      (currentStep === "description" && descriptionProblem !== null) ||
      (currentStep === "instructions" && instructionsEmpty)
    ) {
      setAttempted(true);
      return;
    }
    setAttempted(false);
    setStepIndex((prev) => Math.min(STEP_KEYS.length - 1, prev + 1));
  }

  // q —— 最后一步保存。replace=true 表示覆盖同名样式
  async function save(replace: boolean) {
    setSaveState({ kind: "saving" });
    let result: CreateOutputStyleResult;
    try {
      result = await session.createOutputStyle(form, saveLevel, replace);
    } catch (error) {
      if (!unmountedRef.current)
        setSaveState({
          kind: "failed",
          message: error instanceof Error ? error.message : String(error),
        });
      return;
    }
    if (unmountedRef.current) return;
    if (result.kind === "exists") {
      setSaveState({ kind: "exists" });
      return;
    }
    // 扩展端返回的可用样式列表里没有新样式 → 需要新会话才能看到
    if (
      result.availableStyles === undefined ||
      !result.availableStyles.includes(form.name.trim())
    ) {
      setSaveState({ kind: "savedWithoutReload" });
      return;
    }
    if (switchNow) session.setOutputStyle(form.name.trim());
    onSaved();
  }

  // F —— Enter 提交下一步；textarea 内普通 Enter 保留换行，Cmd/Ctrl+Enter 强制提交
  function handleKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) {
      if (event.currentTarget.tagName !== "TEXTAREA" || event.metaKey || event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        goToNext();
      }
    }
  }

  // z —— 将要写入的样式文件名
  const fileName = styleFileName(form.name);
  // 路径分隔符：跟随 project 路径的风格（\ 或 /）
  const pathSeparator = locations?.project.includes("\\") ? "\\" : "/";
  // 两个保存位置选项（project/user）
  const saveTargets: {
    level: SaveLevel;
    label: string;
    help: string;
    path: string | null;
  }[] = [
    {
      level: "project",
      ...copy.save.project,
      path: locations ? `${locations.project}${pathSeparator}${fileName}` : null,
    },
    {
      level: "user",
      ...copy.save.user,
      path: locations ? `${locations.user}${pathSeparator}${fileName}` : null,
    },
  ];
  // 是否最后一步
  const isLastStep = stepIndex === STEP_KEYS.length - 1;
  // 正在保存
  const isSaving = saveState.kind === "saving";
  // 已保存但需要新会话才可见
  const savedWithoutReload = saveState.kind === "savedWithoutReload";

  // Jb = createPortal → document.body
  return createPortal(
    <Dialog title={copy.title} onClose={onClose} closeOnClickOutside={false}>
      <div className={outputStyleFormStyles.stepCounter}>
        {copy.step(stepIndex + 1, STEP_KEYS.length)}
      </div>

      {/* 步骤 1：名称 */}
      {currentStep === "name" && (
        <div className={outputStyleFormStyles.field}>
          <label htmlFor={fieldId} className={outputStyleFormStyles.label}>
            {copy.name.label}
          </label>
          <input
            ref={firstInputRef}
            id={fieldId}
            type="text"
            className={searchInputStyles.searchInput}
            value={form.name}
            placeholder={copy.name.placeholder}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              const value = event.target.value;
              setForm((prev) => ({ ...prev, name: value }));
            }}
            onKeyDown={handleKeyDown}
          />
          {/* 已尝试提交且校验失败 → 警示文案；否则显示帮助 */}
          {attempted && nameProblem !== null ? (
            <div className={outputStyleFormStyles.problem} role="alert">
              {nameProblem === "taken"
                ? copy.name.problems.taken(form.name.trim())
                : nameProblem === "empty"
                  ? copy.name.problems.empty
                  : copy.name.problems.characters}
            </div>
          ) : (
            <div className={outputStyleFormStyles.help}>{copy.name.help}</div>
          )}
        </div>
      )}

      {/* 步骤 2：描述（可选，不能含 ---） */}
      {currentStep === "description" && (
        <div className={outputStyleFormStyles.field}>
          <label htmlFor={fieldId} className={outputStyleFormStyles.label}>
            {copy.description.label}
          </label>
          <input
            ref={firstInputRef}
            id={fieldId}
            type="text"
            className={searchInputStyles.searchInput}
            value={form.description}
            placeholder={copy.description.placeholder}
            autoComplete="off"
            onChange={(event) => {
              const value = event.target.value;
              setForm((prev) => ({ ...prev, description: value }));
            }}
            onKeyDown={handleKeyDown}
          />
          {attempted && descriptionProblem !== null ? (
            <div className={outputStyleFormStyles.problem} role="alert">
              {copy.description.fence}
            </div>
          ) : (
            <div className={outputStyleFormStyles.help}>{copy.description.help}</div>
          )}
        </div>
      )}

      {/* 步骤 3：指令（textarea；Enter 换行，Cmd/Ctrl+Enter 进入下一步） */}
      {currentStep === "instructions" && (
        <div className={outputStyleFormStyles.field}>
          <label htmlFor={fieldId} className={outputStyleFormStyles.label}>
            {copy.instructions.label}
          </label>
          <textarea
            ref={instructionsRef}
            id={fieldId}
            className={`${searchInputStyles.searchInput} ${outputStyleFormStyles.textarea}`}
            value={form.instructions}
            placeholder={copy.instructions.placeholder}
            rows={6}
            onChange={(event) => {
              const value = event.target.value;
              setForm((prev) => ({ ...prev, instructions: value }));
            }}
            onKeyDown={handleKeyDown}
          />
          {attempted && instructionsEmpty ? (
            <div className={outputStyleFormStyles.problem} role="alert">
              {copy.instructions.empty}
            </div>
          ) : (
            <div className={outputStyleFormStyles.help}>{copy.instructions.help}</div>
          )}
          <label className={outputStyleFormStyles.checkboxRow}>
            <Checkbox
              checked={form.keepCodingInstructions}
              onChange={(event: ReactChangeEvent<HTMLInputElement>) => {
                const checked = event.target.checked;
                setForm((prev) => ({ ...prev, keepCodingInstructions: checked }));
              }}
            />
            <span>{copy.instructions.keepCodingInstructions}</span>
          </label>
          <div className={outputStyleFormStyles.checkboxHelp}>
            {copy.instructions.keepCodingInstructionsHelp}
          </div>
        </div>
      )}

      {/* 步骤 4：选择保存位置（project/user 单选卡片） */}
      {currentStep === "save" && (
        <div className={outputStyleFormStyles.field}>
          <div className={outputStyleFormStyles.label}>{copy.save.label}</div>
          <div role="radiogroup" aria-label={copy.save.label}>
            {saveTargets.map((target) => (
              <div
                key={target.level}
                ref={saveLevel === target.level ? selectedRadioRef : null}
                role="radio"
                tabIndex={0}
                aria-checked={saveLevel === target.level}
                className={`${styleListStyles.styleItem} ${saveLevel === target.level ? styleListStyles.activeStyleItem : ""}`}
                onClick={() => {
                  setSaveLevel(target.level);
                  setSaveState({ kind: "idle" });
                }}
                onKeyDown={(event) => {
                  // 空格或 Enter 选中该位置
                  if (event.key === " " || event.key === "Enter") {
                    event.preventDefault();
                    setSaveLevel(target.level);
                    setSaveState({ kind: "idle" });
                  }
                }}
              >
                <div className={commandMenuStyles.modelContent}>
                  <span className={styleListStyles.styleLabel}>{target.label}</span>
                  <span className={commandMenuStyles.modelDescription}>
                    {target.path !== null ? `${target.path} · ${target.help}` : target.help}
                  </span>
                </div>
                <div className={styleListStyles.checkIcon}>
                  {saveLevel === target.level && <CheckIcon />}
                </div>
              </div>
            ))}
          </div>
          <label className={outputStyleFormStyles.checkboxRow}>
            <Checkbox
              checked={switchNow}
              onChange={(event: ReactChangeEvent<HTMLInputElement>) =>
                setSwitchNow(event.target.checked)
              }
            />
            <span>{copy.save.switchNow}</span>
          </label>
          {saveState.kind === "exists" && (
            <div className={outputStyleFormStyles.problem} role="alert">
              {copy.save.exists(fileName)}
            </div>
          )}
          {saveState.kind === "failed" && (
            <div className={outputStyleFormStyles.problem} role="alert">
              {copy.save.failed(saveState.message)}
            </div>
          )}
          {savedWithoutReload && (
            <div className={outputStyleFormStyles.help} role="status">
              {copy.save.savedWithoutReload}
            </div>
          )}
        </div>
      )}

      {/* 底部按钮：完成 / 下一步(保存/替换) / 返回 */}
      <div className={dialogStyles.actions}>
        {savedWithoutReload ? (
          <button type="button" className={dialogStyles.primaryButton} onClick={onSaved}>
            {copy.done}
          </button>
        ) : (
          <>
            <button
              type="button"
              className={dialogStyles.primaryButton}
              disabled={isSaving}
              onClick={() => {
                if (!isLastStep) goToNext();
                else save(saveState.kind === "exists");
              }}
            >
              {!isLastStep
                ? copy.next
                : saveState.kind === "exists"
                  ? copy.replace
                  : copy.saveButton}
            </button>
            {stepIndex > 0 && (
              <button
                type="button"
                className={dialogStyles.secondaryButton}
                disabled={isSaving}
                onClick={goBack}
              >
                {copy.back}
              </button>
            )}
          </>
        )}
      </div>
    </Dialog>,
    document.body,
  );
}
