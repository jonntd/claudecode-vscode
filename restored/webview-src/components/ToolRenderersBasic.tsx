/**
 * ToolRenderersBasic —— 工具渲染注册表·基础工具类（原版 webview 逆向还原）。
 *
 * 还原 8 个注册表类（pretty.js 行号）：
 *   tW  @268072 → Bash          （body: W5 拒绝原因 + IN 行含复制按钮）
 *   dIe @269253 → PowerShell    （extends tW，仅改 name/commandLabel）
 *   nIe @268899 → Read          （extends F7；body 为 null）
 *   rW  @268949 → Write         （extends F7；header 继承 F7）
 *   oW  @268842 → Edit          （extends F7；body 用 ZEt diff 编辑器）
 *   oIe @269014 → Glob
 *   rIe @269064 → Grep
 *   JEe @268484 → ReadCoalesced （多文件合并读取；body 为 null）
 *
 * 依赖的基类/辅助（同文件内还原）：
 *   uo  @266873 工具渲染基类（header/body/renderInput/renderOutput/toOutputContent/toolDescription）
 *   F7  @268809 文件工具基类（opener + fileToolHeader）
 *   Er  @266865 次级行容器；aa @266002 动作链接；O5 @266191 复制按钮
 *   NEt/tA/dy/cy @266832-266863 可点击 props；nA @266984 长文本判定
 *   W5 @267283 拒绝原因提取（Kw/H5 @267253、jEe @267289）
 *   wj/jy/BKt @191736-191751 结果文本 ANSI 剥离
 *   w9n @268886 编辑行数摘要；S9n @268996 Write 状态文案；wse/iIe @269003-269012
 *   p9n @268132 Bash 权限请求（permissionRequest 用，nc=useId）
 *
 * hooks 语义：G=useRef  B=useState  Z=useEffect  nc=useId  m/k=createElement  me/na=Fragment
 *
 * 偏差说明：
 *  - 原版 Eg @269634 每次调用以 ctx.fileOpener 实例化 opener 依赖类（@269643-269651）；
 *    本文件导出静态数组，故构造参数 opener 可省略，方法内经 ctx.fileOpener 兜底
 *    （两者恒为同一对象，行为一致）。
 *  - ZEt（Monaco diff 编辑器）与 ca（消息内容块模型）为本任务范围外的庞大依赖，
 *    以占位保持调用形状，TODO 见各占位注释。
 *  - ToolCard.tsx 的 ToolRenderer 接口未导出，此处声明同形接口；接线后可改回 type import。
 */

import {
  Fragment,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { ToolUseContent } from "./ToolCard";
import type { HostContext } from "./MessageRow";
import { stylesF2hEIg as eW } from "../styles";
import { DiffEditorInline } from "./ModalDiffDialog";

/* ------------------------------------------------------------------ */
/* 类型                                                                 */
/* ------------------------------------------------------------------ */

/** 工具卡 body 的 extras 参数（与 ToolCard.tsx 内联形状一致） */
interface RendererExtras {
  interruptedByShutdown?: unknown;
  toolDenialUnanswered?: unknown;
  toolUseResult?: unknown;
  questionReplay?: unknown;
}

/**
 * ToolRenderer —— 与 ToolCard.tsx 中的（未导出）ToolRenderer 接口同形。
 * TODO: ToolCard 导出 ToolRenderer 后改回 `import type { ToolRenderer } from "./ToolCard"`。
 */
interface ToolRenderer {
  name: string;
  header: (ctx: HostContext, input: unknown) => ReactNode;
  body: (
    ctx: HostContext,
    input: unknown,
    result: unknown,
    progress: unknown,
    extras: RendererExtras,
  ) => ReactNode;
}

/** header/body 的 input 参数 = ToolUseContent.content.input（运行时 unknown） */
type ToolUseInput = ToolUseContent["content"]["input"];

/** Bash 工具入参 */
interface BashInput {
  command?: string;
  description?: string;
  [k: string]: unknown;
}
/** Read 工具入参 */
interface ReadInput {
  file_path?: string;
  offset?: number;
  limit?: number;
  [k: string]: unknown;
}
/** ReadCoalesced 的单条文件读取 */
interface ReadCoalescedEntry {
  file_path: string;
  offset?: number;
  limit?: number;
  [k: string]: unknown;
}
/** ReadCoalesced 工具入参 */
interface ReadCoalescedInput {
  fileReads?: ReadCoalescedEntry[];
  [k: string]: unknown;
}
/** Edit 工具入参 */
interface EditInput {
  file_path?: string;
  old_string?: string;
  new_string?: string;
  [k: string]: unknown;
}
/** Write 工具入参 */
interface WriteInput {
  file_path?: string;
  content?: unknown;
  [k: string]: unknown;
}
/** Glob 工具入参 */
interface GlobInput {
  pattern?: string;
  path?: string;
  [k: string]: unknown;
}
/** Grep 工具入参 */
interface GrepInput {
  pattern?: string;
  path?: string;
  glob?: string;
  type?: string;
  [k: string]: unknown;
}
/** tool_result 的宽松形态（is_error/content/type/text） */
interface ToolResultLike {
  type?: string;
  is_error?: boolean;
  content?: unknown;
  text?: string;
  [k: string]: unknown;
}

/** fileOpener 完整形态：除 open 外还使用 openContent（@266906/266929/268963/269052/269106）。
 *  MessageRow.HostContext.fileOpener 只声明了 open，故此处收窄。 */
interface FileOpenerFull {
  open: (path: string, loc?: unknown) => void;
  openContent: (content: string, label: string, editable: boolean) => void;
}
function hostFileOpener(ctx: HostContext): FileOpenerFull {
  const opener = ctx.fileOpener as FileOpenerFull | undefined;
  if (opener && typeof opener.open === "function") return opener;
  return {
    open: (path: string, loc?: unknown) => {
      if (typeof (ctx as any).openFile === "function") {
        (ctx as any).openFile(path, loc);
      } else if (typeof (ctx as any).openURL === "function") {
        (ctx as any).openURL(`file://${path}`);
      }
    },
    openContent: (content: string, label: string, editable: boolean) => {
      if (opener && typeof opener.openContent === "function") {
        opener.openContent(content, label, editable);
      }
    },
  };
}

/** ctx.renderContent：HostContext 未声明该方法（[k: string]: unknown），原版 @266940 使用 */
interface RenderHostContext extends HostContext {
  renderContent(block: unknown): ReactNode;
}
function renderHost(ctx: HostContext): RenderHostContext {
  return ctx as RenderHostContext;
}

/* ------------------------------------------------------------------ */
/* 样式模块（styles.ts 未收录的，本地内联并注明原符号与行号）                  */
/* ------------------------------------------------------------------ */

/** Ft @266817 —— toolCard 模块（hash ZUQaOA，与 ToolCard.tsx 本地内联一致） */
const Ft = {
  root: "root_ZUQaOA",
  toolSummary: "toolSummary_ZUQaOA",
  toolNameText: "toolNameText_ZUQaOA",
  toolNameTextSecondary: "toolNameTextSecondary_ZUQaOA",
  toolNameTextSecondaryPlaintext: "toolNameTextSecondaryPlaintext_ZUQaOA",
  toolBody: "toolBody_ZUQaOA",
  toolBodyPlainText: "toolBodyPlainText_ZUQaOA",
  toolBodyGrid: "toolBodyGrid_ZUQaOA",
  toolBodyRow: "toolBodyRow_ZUQaOA",
  toolBodyRowLabel: "toolBodyRowLabel_ZUQaOA",
  toolBodyRowContent: "toolBodyRowContent_ZUQaOA",
  toolBodyRowContent_disableClipping: "toolBodyRowContent_disableClipping_ZUQaOA",
} as const;

/** HEe @266864 —— Er 次级行模块（hash mLrg7g） */
const HEe = { secondaryLine: "secondaryLine_mLrg7g", content: "content_mLrg7g" } as const;

/** cse @266190 —— O5 复制按钮模块（hash CEmTFw） */
const cse = { copyButton: "copyButton_CEmTFw", copyIcon: "copyIcon_CEmTFw" } as const;

/** XEt @268948 —— Write body 包裹模块（hash fKyNXw） */
const XEt = { toolBodyWrapper: "toolBodyWrapper_fKyNXw" } as const;

/** YEt @268808 —— Edit body 包裹模块（hash R6H5ZA） */
const YEt = { toolBodyWrapper: "toolBodyWrapper_R6H5ZA" } as const;

/** ui @267231 —— 权限请求模块（hash qlaBag；PermissionCard.tsx 本地同源）。
 *  仅取本文件 permissionRequest 用到的键。 */
const ui = {
  permissionRequestHeader: "permissionRequestHeader_qlaBag",
  permissionRequestInput: "permissionRequestInput_qlaBag",
  permissionRequestDescription: "permissionRequestDescription_qlaBag",
  permissionPath: "permissionPath_qlaBag",
} as const;

/* ------------------------------------------------------------------ */
/* 可点击 props 辅助（NEt/tA/dy/cy @266832-266863）                        */
/* ------------------------------------------------------------------ */

/** cy @266859 —— 可展开内容的无障碍提示文案 */
const OPEN_FULL_TEXT_HINT = "Press Enter to open the full text in an editor tab";

/** NEt @266832 —— 点击/键盘激活回调的标准 props（跳过内部交互元素；调用方已判空） */
function clickableProps(onOpen: () => void) {
  return {
    tabIndex: 0,
    onClick: (ev: React.MouseEvent<Element>) => {
      const { currentTarget, target } = ev;
      if (!(target instanceof Element) || !currentTarget.contains(target)) return;
      const interactive = target.closest('button, [role="button"], a[href]');
      if (interactive !== null && interactive !== currentTarget && currentTarget.contains(interactive)) return;
      onOpen();
    },
    onKeyDown: (ev: React.KeyboardEvent<Element>) => {
      if (ev.target !== ev.currentTarget) return;
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        if (!ev.repeat) onOpen();
      }
    },
    style: { cursor: "pointer" as const },
  };
}

/** tA @266851 —— button 角色 + 可选 aria-label + clickableProps */
function actionProps(onOpen: (() => void) | undefined, ariaLabel?: string) {
  if (!onOpen) return {};
  return {
    role: "button" as const,
    ...(ariaLabel !== undefined && { "aria-label": ariaLabel }),
    ...clickableProps(onOpen),
  };
}

/** dy @266860 —— 展开 full text 的 aria-description + clickableProps */
function openFullTextProps(onOpen: (() => void) | undefined, description: string) {
  if (!onOpen) return {};
  return { "aria-description": description, ...clickableProps(onOpen) };
}

/* ------------------------------------------------------------------ */
/* 共享小组件                                                            */
/* ------------------------------------------------------------------ */

/** Er @266865 —— 次级说明行（状态/摘要/拒绝原因容器） */
function Er({
  children,
  onClick,
  expanded,
}: {
  children: ReactNode;
  onClick?: () => void;
  expanded?: boolean;
}): ReactNode {
  return (
    <div className={HEe.secondaryLine} aria-expanded={expanded} {...actionProps(onClick)}>
      <span className={HEe.content}>{children}</span>
    </div>
  );
}

/** Mb @265999 —— 阻止默认与冒泡 */
function preventAndStop(ev: { preventDefault: () => void; stopPropagation: () => void }): void {
  ev.preventDefault();
  ev.stopPropagation();
}

/** aa @266002 —— 动作链接（href="#"，点击执行 onAction） */
function ActionLink({
  onAction,
  className,
  style,
  children,
}: {
  onAction: () => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}): ReactNode {
  return (
    <a
      href="#"
      className={className}
      style={style}
      onClick={(ev) => {
        preventAndStop(ev);
        onAction();
      }}
    >
      {children}
    </a>
  );
}

/** g5 @254722 —— 已复制状态图标（heroicons check，20×20） */
function IconCheck({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** rH @254806 —— 复制图标（heroicons clipboard-document，20×20，双 path） */
function IconCopy({ className }: { className?: string }): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M15.988 3.012A2.25 2.25 0 0 1 18 5.25v6.5A2.25 2.25 0 0 1 15.75 14H13.5v-3.379a3 3 0 0 0-.879-2.121l-3.12-3.121a3 3 0 0 0-1.402-.791 2.252 2.252 0 0 1 1.913-1.576A2.25 2.25 0 0 1 12.25 1h1.5a2.25 2.25 0 0 1 2.238 2.012ZM11.5 3.25a.75.75 0 0 1 .75-.75h1.5a.75.75 0 0 1 .75.75v.25h-3v-.25Z"
        clipRule="evenodd"
      />
      <path d="M3.5 6A1.5 1.5 0 0 0 2 7.5v9A1.5 1.5 0 0 0 3.5 18h7a1.5 1.5 0 0 0 1.5-1.5v-5.879a1.5 1.5 0 0 0-.44-1.06L8.44 6.439A1.5 1.5 0 0 0 7.378 6H3.5Z" />
    </svg>
  );
}

/** O5 @266191 —— 复制按钮（复制成功显示 ✓ 2s） */
function CopyButton({
  getText,
  className,
  label = "Copy code",
  onCopied,
}: {
  getText: () => string;
  className?: string;
  label?: string;
  onCopied?: (ok: boolean) => void;
}): ReactNode {
  const [copied, setCopied] = useState(false);
  function copy() {
    const text = getText();
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
          onCopied?.(true);
        },
        () => onCopied?.(false),
      );
  }
  return (
    <button
      className={`${cse.copyButton} ${className ?? ""}`}
      onClick={copy}
      title={label}
      aria-label={`${label} to clipboard`}
    >
      {copied ? <IconCheck className={cse.copyIcon} /> : <IconCopy className={cse.copyIcon} />}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* 文本/结果辅助                                                        */
/* ------------------------------------------------------------------ */

/** nA @266984 —— 内容超长判定（>250 字符或 >3 行则可展开到编辑器） */
function isLongText(text: string): boolean {
  return text.length > 250 || text.split("\n").length > 3;
}

/** BKt @191734 —— ANSI 转义序列（CSI/OSC/其他）正则 */
const ANSI_ESCAPE_RE = new RegExp(
  "(?:\\u001B\\[|\\u009B)[0-9:;<=>?]*[ -/]*[@-~]|\\u001B\\][^\\u0007\\u001B]*(?:\\u0007|\\u001B\\\\)|\\u001B[()*+][0-~]|\\u001B[@-Z\\\\^_0-9=>c]",
  "g",
);

/** jy @191739 —— 剥离 ANSI 转义 */
function stripAnsi(text: string): string {
  return text.replace(ANSI_ESCAPE_RE, "");
}

/** wj @191742 —— 对 tool_result 文本（或 text 块）剥离 ANSI */
function stripResultAnsi(result: ToolResultLike): ToolResultLike {
  if (typeof result.content === "string") return { ...result, content: stripAnsi(result.content) };
  if (Array.isArray(result.content))
    return {
      ...result,
      content: result.content.map((block) =>
        block && typeof block === "object" && (block as ToolResultLike).type === "text"
          ? { ...(block as ToolResultLike), text: stripAnsi((block as ToolResultLike).text as string) }
          : block,
      ),
    };
  return result;
}

/** Kw @267253 —— 无理由拒绝的固定文案 */
const REJECTION_NO_REASON =
  "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed.";
/** VEe @267255 —— 留在计划模式的固定文案（iW 用，本文件仅声明对齐原模块） */
const STAY_IN_PLAN_MESSAGE = "User chose to stay in plan mode and continue planning";
/** H5 @267256 —— 带理由拒绝的固定前缀 */
const REJECTION_WITH_REASON_PREFIX =
  "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). The user provided the following reason for the rejection: ";

/** jEe @267289 —— "Reason: " 前缀节点 */
function rejectionReasonNode(reason: string): ReactNode {
  return (
    <Fragment>
      <b>Reason: </b> {reason}
    </Fragment>
  );
}

/** W5 @267283 —— 从 is_error 结果提取用户拒绝理由（固定文案不显示） */
function extractRejectionReason(result: ToolResultLike | undefined): ReactNode {
  if (!result || !result.is_error || typeof result.content !== "string") return;
  const content = result.content;
  if (
    content.includes("<tool_use_error>") ||
    content === REJECTION_NO_REASON ||
    !content.startsWith(REJECTION_WITH_REASON_PREFIX)
  )
    return;
  return rejectionReasonNode(content.replace(REJECTION_WITH_REASON_PREFIX, ""));
}

/** w9n @268886 —— Edit 行数增删摘要 */
function editLineSummary(oldString: string, newString: string): string {
  const oldLines = oldString.split("\n").length;
  const newLines = newString.split("\n").length;
  const added = Math.max(0, newLines - oldLines);
  const removed = Math.max(0, oldLines - newLines);
  if (added > 0 && removed > 0)
    return `Added ${added} line${added !== 1 ? "s" : ""}, removed ${removed} line${removed !== 1 ? "s" : ""}`;
  else if (added > 0) return `Added ${added} line${added !== 1 ? "s" : ""}`;
  else if (removed > 0) return `Removed ${removed} line${removed !== 1 ? "s" : ""}`;
  else return "Modified";
}

/** S9n @268996 —— Write 状态文案 */
function writeStatusLine(input: WriteInput, isError: unknown): string {
  if (isError) return "Write failed";
  if (typeof input.content !== "string") return "Write succeeded";
  const lines = input.content.split("\n").length;
  return `${lines} line${lines !== 1 ? "s" : ""}`;
}

/** iIe @269003 —— 搜索超时（结果不完整）提示前缀 */
const INCOMPLETE_SEARCH_NOTICE =
  "The search stopped before it finished, most likely at its time limit, so these results are incomplete: more matches may exist. Search a more specific path or pattern.";

/** wse @269005 —— 输出文本按行拆分（去掉超时提示前缀，滤空行） */
function outputLines(resultText: string | undefined): string[] {
  const trimmed = resultText?.trim() ?? "";
  return (trimmed.startsWith(INCOMPLETE_SEARCH_NOTICE) ? trimmed.slice(INCOMPLETE_SEARCH_NOTICE.length) : trimmed)
    .split("\n")
    .filter((line) => line.length > 0);
}

/* ------------------------------------------------------------------ */
/* 范围外庞大依赖的占位                                                   */
/* ------------------------------------------------------------------ */

/**
 * ca @186724 —— 消息内容块模型（庞大类：partial/narrationHint/key/toolResultSignal/
 * progressSignal/questionReplaySignal/revision 等）。
 * renderOutput 只做 `new ca(result)` 后交给 ctx.renderContent；占位仅保存 content。
 * TODO: 按 @186724 完整还原（预计属于消息模型任务）。
 */
class ContentBlockModel {
  content: unknown;
  constructor(content: unknown) {
    this.content = content;
  }
}

/**
 * ZEt @268676 —— Monaco 只读 inline diff 编辑器（Edit body 的最深子渲染）。
 * 真身已在 ./ModalDiffDialog 完整还原（DiffEditorInline，含展开为模态）；
 * Monaco 命名空间经 main.tsx 注入 globalThis.gh（npm monaco-editor editor.api）。
 */
function DiffView(props: {
  original: string;
  modified: string;
  language?: string;
  filePath: string;
}): ReactNode {
  return <DiffEditorInline {...props} />;
}

/* ------------------------------------------------------------------ */
/* uo @266873 —— 工具渲染基类                                            */
/* ------------------------------------------------------------------ */

export class ToolRendererBase implements ToolRenderer {
  /** 注册表 hidden 标记（ToolCard 据此整卡隐藏） */
  hidden = false;
  name = "";

  header(_ctx: HostContext, _input: ToolUseInput): ReactNode {
    return (
      <Fragment>
        <span className={Ft.toolNameText}>{this.name}</span>
      </Fragment>
    );
  }

  /** 默认 body：可选描述 + IN/OUT 两行网格 */
  body(ctx: HostContext, input: ToolUseInput, result: ToolUseInput, _progress: unknown, _extras: RendererExtras): ReactNode {
    const inputRow = this.renderInput(ctx, input);
    const outputRow = this.renderOutput(ctx, result, input);
    const description = this.toolDescription(input);
    return (
      <Fragment>
        {description && <Er>{description}</Er>}
        {(inputRow || outputRow) && (
          <div className={Ft.toolBody}>
            <div className={Ft.toolBodyGrid}>{[inputRow, outputRow]}</div>
          </div>
        )}
      </Fragment>
    );
  }

  /** 默认无权限 UI */
  permissionRequest(
    _ctx: HostContext,
    _input: ToolUseInput,
    _onInputChange?: unknown,
    _channel?: unknown,
  ): ReactNode {
    return null;
  }

  /** IN 行：JSON.stringify(input, 2)，超长可点开到编辑器 */
  renderInput(ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as Record<string, unknown> | undefined;
    if (t && Object.keys(t).length > 0) {
      const text = JSON.stringify(t, null, 2);
      const open = isLongText(text)
        ? () => {
            hostFileOpener(ctx).openContent(text, `${this.name} tool input`, false);
          }
        : undefined;
      return (
        <div className={Ft.toolBodyRow}>
          <div className={Ft.toolBodyRowLabel}>IN</div>
          <div className={Ft.toolBodyRowContent} {...openFullTextProps(open, OPEN_FULL_TEXT_HINT)}>
            <pre>{text}</pre>
          </div>
        </div>
      );
    }
    return null;
  }

  /** OUT 行：toOutputContent 摊平文本 + ca 包装后交 ctx.renderContent */
  renderOutput(ctx: HostContext, result: ToolUseInput, _input?: ToolUseInput): ReactNode {
    const res = result as ToolResultLike | undefined;
    if (res && Object.keys(res).length > 0) {
      const text = this.toOutputContent(res);
      const open =
        text && isLongText(text)
          ? () => {
              hostFileOpener(ctx).openContent(text, `${this.name} tool output`, false);
            }
          : undefined;
      const block = new ContentBlockModel(res);
      return (
        <div className={Ft.toolBodyRow}>
          <div className={Ft.toolBodyRowLabel}>OUT</div>
          <div className={Ft.toolBodyRowContent} {...openFullTextProps(open, OPEN_FULL_TEXT_HINT)}>
            {renderHost(ctx).renderContent(block)}
          </div>
        </div>
      );
    }
    return null;
  }

  /** 摊平 tool_result 文本；其余块类型一律空串 */
  toOutputContent(result: ToolResultLike): string {
    switch (result.type) {
      case "text":
        return result.text as string;
      case "tool_result": {
        const tr = result;
        if (typeof tr.content === "string") return tr.content;
        else if (Array.isArray(tr.content))
          return tr.content
            .map((item) => this.toOutputContent(item as ToolResultLike))
            .filter((part) => !!part)
            .join("\n");
        return "";
      }
      case "image":
      case "tool_use":
      case "server_tool_use":
      case "web_search_tool_result":
      case "web_fetch_tool_result":
      case "code_execution_tool_result":
      case "bash_code_execution_tool_result":
      case "text_editor_code_execution_tool_result":
      case "tool_search_tool_result":
      case "container_upload":
      case "tool_reference":
      case "document":
      case "thinking":
      case "redacted_thinking":
      case "search_result":
      default:
        return "";
    }
  }

  /** 默认无描述 */
  toolDescription(_input: ToolUseInput): string | undefined {
    return;
  }
}

/* ------------------------------------------------------------------ */
/* p9n @268132 —— Bash/PowerShell 权限请求（可编辑命令行）                  */
/* ------------------------------------------------------------------ */

function BashPermissionRequest({
  input,
  onInputChange,
  commandLabel,
}: {
  input: BashInput;
  onInputChange: (next: BashInput) => void;
  commandLabel: string;
}): ReactNode {
  const ref = useRef<HTMLDivElement | null>(null);
  const headerId = useId(); // nc
  const descId = useId(); // nc
  const sync = () => {
    if (ref.current) {
      const text = ref.current.textContent || "";
      onInputChange({ ...input, command: text });
    }
  };
  return (
    <Fragment>
      <div className={ui.permissionRequestHeader} id={headerId}>
        {"Allow this "}
        {commandLabel}
        {" command?"}
      </div>
      <div
        className={`${ui.permissionRequestInput} ${eW.bashCommand}`}
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-labelledby={headerId}
        aria-describedby={input.description ? descId : undefined}
        onInput={sync}
        spellCheck={false}
        ref={ref}
      >
        {input.command}
      </div>
      {input.description && (
        <div id={descId} className={ui.permissionRequestDescription}>
          {input.description}
        </div>
      )}
    </Fragment>
  );
}

/* ------------------------------------------------------------------ */
/* F7 @268809 —— 文件工具基类（opener + fileToolHeader）                   */
/* ------------------------------------------------------------------ */

class FileToolRendererBase extends ToolRendererBase {
  /** 原版由 Eg 以 ctx.fileOpener 注入（@269643-269651）；静态数组场景可省，方法内兜底 */
  opener?: FileOpenerFull;
  constructor(opener?: FileOpenerFull) {
    super();
    this.opener = opener;
  }
  protected openerFor(ctx: HostContext): FileOpenerFull {
    return this.opener ?? hostFileOpener(ctx);
  }
  header(ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as { file_path?: string };
    return this.fileToolHeader(ctx, this.name, t.file_path);
  }
  /** 文件头：名称 + 可点开的文件名链接（无路径时退化为 "<名> file"） */
  protected fileToolHeader(ctx: HostContext, name: string, path: string | undefined, loc?: unknown): ReactNode {
    const base = path?.split("/").pop();
    if (base)
      return (
        <Fragment>
          <span className={Ft.toolNameText}>{name}</span>
          {" "}
          <span className={Ft.toolNameTextSecondary}>
            <ActionLink
              onAction={() => {
                this.openerFor(ctx).open(path as string, loc);
              }}
            >
              {base}
            </ActionLink>
          </span>
        </Fragment>
      );
    return (
      <Fragment>
        <span className={Ft.toolNameText}>{name}</span>
        {" file"}
      </Fragment>
    );
  }
}

/* ------------------------------------------------------------------ */
/* tW @268072 → Bash；dIe @269253 → PowerShell                           */
/* ------------------------------------------------------------------ */

class BashToolRenderer extends ToolRendererBase {
  name = "Bash";
  commandLabel = "bash";

  header(_ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as BashInput;
    return (
      <Fragment>
        <span className={Ft.toolNameText}>{[this.name, " "]}</span>
        {t.description && (
          <span className={Ft.toolNameTextSecondaryPlaintext}>{t.description}</span>
        )}
      </Fragment>
    );
  }

  /** body：拒绝原因（有则不显示 OUT）+ IN 行（含复制按钮） */
  body(ctx: HostContext, input: ToolUseInput, result: ToolUseInput): ReactNode {
    const t = input as BashInput;
    const reason = extractRejectionReason(result as ToolResultLike | undefined); // W5
    const inputRow = this.renderInput(ctx, input);
    const outputRow = !reason ? this.renderOutput(ctx, result) : undefined;
    return (
      <Fragment>
        {reason && <Er>{reason}</Er>}
        <div className={Ft.toolBody}>
          <div className={Ft.toolBodyGrid}>
            {inputRow}
            {outputRow}
          </div>
        </div>
      </Fragment>
    );
  }

  renderInput(ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as BashInput;
    const command = t.command || "";
    const open = isLongText(command)
      ? () => {
          hostFileOpener(ctx).openContent(command, "command", false);
        }
      : undefined;
    return (
      <div className={`${Ft.toolBodyRow} ${eW.inputRow}`}>
        <div className={Ft.toolBodyRowLabel}>IN</div>
        <div className={Ft.toolBodyRowContent} {...openFullTextProps(open, OPEN_FULL_TEXT_HINT)}>
          <pre>{t.command}</pre>
        </div>
        <CopyButton getText={() => t.command ?? ""} className={eW.copyButton} />
      </div>
    );
  }

  /** OUT 前剥离 ANSI（wj @191742） */
  renderOutput(ctx: HostContext, result: ToolUseInput, input?: ToolUseInput): ReactNode {
    const res = result as ToolResultLike | undefined;
    return super.renderOutput(ctx, res && stripResultAnsi(res), input);
  }

  permissionRequest(ctx: HostContext, input: ToolUseInput, onInputChange?: unknown): ReactNode {
    return (
      <BashPermissionRequest
        input={input as BashInput}
        onInputChange={onInputChange as (next: BashInput) => void}
        commandLabel={this.commandLabel}
      />
    );
  }
}

/** dIe @269253 —— 仅改名称与权限文案标签 */
class PowerShellToolRenderer extends BashToolRenderer {
  name = "PowerShell";
  commandLabel = "PowerShell";
}

/* ------------------------------------------------------------------ */
/* nIe @268899 → Read                                                    */
/* ------------------------------------------------------------------ */

class ReadToolRenderer extends FileToolRendererBase {
  name = "Read";

  header(ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as ReadInput;
    const base = t.file_path?.split("/").pop();
    if (base) {
      const startLine = t.offset ? t.offset + 1 : 1;
      const endLine = t.limit ? startLine + t.limit - 1 : undefined;
      let suffix = "";
      if (t.offset !== undefined && t.limit !== undefined) suffix = ` (lines ${t.offset + 1}-${t.offset + t.limit})`;
      else if (t.offset !== undefined && t.limit === undefined) suffix = ` (from line ${t.offset + 1})`;
      return (
        <Fragment>
          <span className={Ft.toolNameText}>Read </span>
          <span className={Ft.toolNameTextSecondary}>
            <ActionLink
              onAction={() => {
                this.openerFor(ctx).open(t.file_path as string, { startLine, endLine });
              }}
            >
              {base}
            </ActionLink>
          </span>
          {suffix && <span>{suffix}</span>}
        </Fragment>
      );
    }
    return (
      <Fragment>
        <span className={Ft.toolNameText}>Read</span>
      </Fragment>
    );
  }

  /** Read 不渲染 body（原版 body(e,t,n) => null） */
  body(_ctx: HostContext, _input: ToolUseInput, _result: ToolUseInput): ReactNode {
    return null;
  }

  permissionRequest(_ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as ReadInput;
    const base = (t.file_path || "").split("/").pop();
    return (
      <Fragment>
        <div className={ui.permissionRequestHeader}>
          {"Allow reading from "}
          <span className={ui.permissionPath}>{base}</span>
          {"?"}
        </div>
      </Fragment>
    );
  }
}

/* ------------------------------------------------------------------ */
/* rW @268949 → Write（header 继承 F7）                                   */
/* ------------------------------------------------------------------ */

class WriteToolRenderer extends FileToolRendererBase {
  name = "Write";

  /** body：状态行 + 拒绝原因 + 内容 pre（超长可点开到编辑器） */
  body(ctx: HostContext, input: ToolUseInput, result: ToolUseInput): ReactNode {
    const t = input as WriteInput;
    const res = result as ToolResultLike | undefined;
    const isError = res && res.is_error;
    const content = typeof t.content === "string" ? t.content : JSON.stringify(t.content, null, 2);
    const reason = extractRejectionReason(res);
    const base = (t.file_path || "").split("/").pop() || "file";
    const open =
      content && isLongText(content)
        ? () => {
            hostFileOpener(ctx).openContent(content, `Write ${base}`, false);
          }
        : undefined;
    return (
      <Fragment>
        <Er>{writeStatusLine(t, isError)}</Er>
        {reason && <Er>{reason}</Er>}
        <div className={`${Ft.toolBody} ${XEt.toolBodyWrapper}`}>
          <div className={Ft.toolBodyRowContent} {...openFullTextProps(open, OPEN_FULL_TEXT_HINT)}>
            <pre>{content}</pre>
          </div>
        </div>
      </Fragment>
    );
  }

  permissionRequest(_ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as WriteInput;
    const base = (t.file_path || "").split("/").pop();
    return (
      <Fragment>
        <div className={ui.permissionRequestHeader}>
          {"Allow write to "}
          <span className={ui.permissionPath}>{base}</span>
          {"?"}
        </div>
      </Fragment>
    );
  }
}

/* ------------------------------------------------------------------ */
/* oW @268842 → Edit                                                     */
/* ------------------------------------------------------------------ */

class EditToolRenderer extends FileToolRendererBase {
  name = "Edit";

  header(ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as EditInput;
    // Edit 头附带 searchText 定位参数（fileToolHeader 第三参传给 opener.open）
    return this.fileToolHeader(ctx, this.name, t.file_path, {
      searchText: t.new_string,
    });
  }

  /** body：增删摘要/失败 + 拒绝原因 + Monaco diff（ZEt） */
  body(_ctx: HostContext, input: ToolUseInput, result: ToolUseInput): ReactNode {
    const t = input as EditInput;
    const res = result as ToolResultLike | undefined;
    const summary =
      res && res.is_error ? "Edit failed" : editLineSummary(t.old_string || "", t.new_string || "");
    const reason = extractRejectionReason(res);
    return (
      <Fragment>
        <Er>{summary}</Er>
        {reason && <Er>{reason}</Er>}
        <div className={`${Ft.toolBody} ${YEt.toolBodyWrapper}`}>
          <DiffView
            original={t.old_string || ""}
            modified={t.new_string || ""}
            filePath={t.file_path || ""}
          />
        </div>
      </Fragment>
    );
  }

  permissionRequest(_ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as EditInput;
    const base = t.file_path!.split("/").pop(); // 原版假定 file_path 存在（@268872）
    return (
      <Fragment>
        <div className={ui.permissionRequestHeader}>
          {"Make this edit to "}
          <span className={ui.permissionPath}>{base}</span>
          {"?"}
        </div>
      </Fragment>
    );
  }
}

/* ------------------------------------------------------------------ */
/* oIe @269014 → Glob；rIe @269064 → Grep                                */
/* ------------------------------------------------------------------ */

class GlobToolRenderer extends ToolRendererBase {
  name = "Glob";

  header(_ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as GlobInput;
    return (
      <div>
        <span className={Ft.toolNameText}>Glob</span>
        <span className={Ft.toolNameTextSecondary}>
          {'pattern: "'}
          {t.pattern}
          {'"'}
        </span>
      </div>
    );
  }

  permissionRequest(_ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as GlobInput;
    return (
      <Fragment>
        <div className={ui.permissionRequestHeader}>
          {t.path ? (
            <Fragment>
              {"Allow glob search in "}
              <span className={ui.permissionPath}>{t.path}</span>
              {"?"}
            </Fragment>
          ) : (
            "Allow this glob command"
          )}
        </div>
      </Fragment>
    );
  }

  /** body：仅一行计数摘要（"No files found"/"Found N files"），点开看完整输出 */
  body(ctx: HostContext, _input: ToolUseInput, result: ToolUseInput): ReactNode {
    if (!result) return null;
    const res = result as ToolResultLike;
    const text = this.toOutputContent(res);
    const lines = outputLines(text);
    const count = lines.length === 1 && lines[0] === "No files found" ? 0 : lines.length;
    return (
      <Er
        onClick={
          text
            ? () => {
                hostFileOpener(ctx).openContent(text, "Glob output", false);
              }
            : undefined
        }
      >
        {count === 0 ? "No files found" : count === 1 ? "Found 1 file" : `Found ${count} files`}
      </Er>
    );
  }
}

class GrepToolRenderer extends ToolRendererBase {
  name = "Grep";

  header(_ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as GrepInput;
    const filters: string[] = [];
    if (t.path) filters.push(`in ${t.path}`);
    if (t.glob) filters.push(`glob: ${t.glob}`);
    if (t.type) filters.push(`type: ${t.type}`);
    return (
      <div>
        <span className={Ft.toolNameText}>Grep</span>
        {" "}
        <span className={Ft.toolNameTextSecondary}>
          {'"'}
          {t.pattern}
          {'"'}
          {filters.length > 0 && ` (${filters.join(", ")})`}
        </span>
      </div>
    );
  }

  permissionRequest(_ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as GrepInput;
    return (
      <Fragment>
        <div className={ui.permissionRequestHeader}>
          {t.path ? (
            <Fragment>
              {"Allow grep in "}
              <span className={ui.permissionPath}>{t.path}</span>
              {"?"}
            </Fragment>
          ) : (
            "Allow this grep command"
          )}
        </div>
      </Fragment>
    );
  }

  /** body：仅一行输出行数摘要，点开看完整输出 */
  body(ctx: HostContext, _input: ToolUseInput, result: ToolUseInput): ReactNode {
    if (!result) return null;
    const res = result as ToolResultLike;
    const text = this.toOutputContent(res);
    const count = outputLines(text).length;
    return (
      <Er
        onClick={
          text
            ? () => {
                hostFileOpener(ctx).openContent(text, "Grep output", false);
              }
            : undefined
        }
      >
        {count === 0 ? "No matches found" : count === 1 ? "1 line of output" : `${count} lines of output`}
      </Er>
    );
  }
}

/* ------------------------------------------------------------------ */
/* JEe @268484 → ReadCoalesced（多文件合并读取）                            */
/* ------------------------------------------------------------------ */

class ReadCoalescedToolRenderer extends ToolRendererBase {
  opener?: FileOpenerFull;
  name = "ReadCoalesced";
  constructor(opener?: FileOpenerFull) {
    super();
    this.opener = opener;
  }
  protected openerFor(ctx: HostContext): FileOpenerFull {
    return this.opener ?? hostFileOpener(ctx);
  }

  /** 头部：Read + 逐文件名链接（带行号范围后缀） */
  header(ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as ReadCoalescedInput;
    return (
      <Fragment>
        <span className={Ft.toolNameText}>Read </span>
        {(t.fileReads || []).map((read, idx) => {
          const startLine = read.offset ? read.offset + 1 : 1;
          let suffix = "";
          if (read.offset !== undefined && read.limit !== undefined)
            suffix = ` (lines ${read.offset + 1}-${read.offset + read.limit})`;
          else if (read.offset !== undefined && read.limit === undefined)
            suffix = ` (from line ${read.offset + 1})`;
          const base = read.file_path.split("/").pop() || read.file_path;
          return (
            <Fragment key={idx}>
              {idx > 0 && <span>{", "}</span>}
              <span className={Ft.toolNameTextSecondary}>
                <ActionLink
                  onAction={() => {
                    this.openerFor(ctx).open(read.file_path, { startLine });
                  }}
                >
                  {base}
                </ActionLink>
              </span>
              {suffix && <span>{" "}{suffix}</span>}
            </Fragment>
          );
        })}
      </Fragment>
    );
  }

  /** 原版 body(e,t,n) => null：无 body */
  body(_ctx: HostContext, _input: ToolUseInput, _result: ToolUseInput): ReactNode {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* basicToolRenderers —— 注册表基础段（原版 Eg @269634 中的对应实例）        */
/* ------------------------------------------------------------------ */

/**
 * 原版 Eg @269634 每次调用 new 出全部 24 个实例；本文件只负责 8 个基础工具类。
 * opener 依赖类以无参构造（方法内经 ctx.fileOpener 兜底，见类注释）。
 * TODO: ToolCard.tsx 接线时按此数组替换对应 toolRenderer 占位项。
 */
/**
 * Cse @5229708 —— NotebookEdit：header 显示 ipynb 文件名（可点开）+ :cell_id；
 *   body 只有三态文案（Success / Failed / Pending）与整段 new_source。
 */
class NotebookEditToolRenderer extends ToolRendererBase {
  name = "NotebookEdit";

  header(ctx: HostContext, input: ToolUseInput): ReactNode {
    const t = input as { notebook_path?: string; cell_id?: string };
    const file = t.notebook_path?.split("/").pop();
    if (!file) {
      return (
        <Fragment>
          <span className={Ft.toolNameText}>Edit Notebook Cell</span>
        </Fragment>
      );
    }
    return (
      <Fragment>
        <span className={Ft.toolNameText}>Edit Notebook Cell </span>
        <span className={Ft.toolNameTextSecondary}>
          <ActionLink onAction={() => hostFileOpener(ctx).open(t.notebook_path as string)}>
            {file}
            {t.cell_id && <span>{":" + t.cell_id}</span>}
          </ActionLink>
        </span>
      </Fragment>
    );
  }

  body(_ctx: HostContext, input: ToolUseInput, result: ToolUseInput): ReactNode {
    const res = result as { is_error?: boolean } | undefined;
    const status = res ? (res.is_error ? "Failed" : "Success") : "Pending";
    const source = (input as { new_source?: string })?.new_source ?? "[No content]";
    return (
      <Fragment>
        <Er>{status}</Er>
        <div className={Ft.toolBody}>
          <div className={`${Ft.toolBodyRowContent} ${Ft.toolBodyRowContent_disableClipping}`}>
            <pre>{source}</pre>
          </div>
        </div>
      </Fragment>
    );
  }
}

export const basicToolRenderers: ToolRenderer[] = [
  new BashToolRenderer(), // tW @268072 → "Bash"
  new PowerShellToolRenderer(), // dIe @269253 → "PowerShell"
  new ReadToolRenderer(), // nIe @268899 → "Read"
  new WriteToolRenderer(), // rW @268949 → "Write"
  new EditToolRenderer(), // oW @268842 → "Edit"
  new GlobToolRenderer(), // oIe @269014 → "Glob"
  new GrepToolRenderer(), // rIe @269064 → "Grep"
  new ReadCoalescedToolRenderer(), // JEe @268484 → "ReadCoalesced"
  new NotebookEditToolRenderer(), // Cse @5229708 → "NotebookEdit"
];
