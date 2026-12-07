/**
 * ContentBlock —— 消息内容块渲染器（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   z7  @269706  入口包装：透传 + content.version
 *   F9n @269710  memo：xR 错误边界按 engineCard/version 重置
 *   B9n @269715  内容块分派（105 行）：
 *                  tool_reference → code 徽标
 *                  text           → 纯文本 AEt（@mention 芯片化 F7n）/ markdown Ic（流式 settledBlocks）
 *                  image          → base64 附件芯片 uH
 *                  document       → base64/text 附件芯片（点击下载 Mkt）
 *                  tool_use       → 部分流式未完成时隐藏；否则 kse 工具卡
 *                  tool_result    → pre 文本 / 数组逐块递归 z7（F9n memo + 独立 xR 边界）
 *                  fallback       → null
 *                  thinking       → F5 可见时 SEt 内联；否则 DEt 手风琴
 *                  其他           → unknownContent 提示
 *   yoe @254603  tool_reference 判定
 *   F5  @266601  thinking 块是否可见（有正文+签名；zEe 缓存解码）
 *   AEt @266672  纯文本 span（dir=auto）+ F7n @266684 @mention 芯片（复用 MarkdownRenderer）
 *   xR  @254989  错误边界：子树抛错 → ewn @255014 错误卡（图标+标题+重启提示+排障链接+消息）；
 *                resetKey 变化按 prevState.hasError + Object.is 重置（F9n @269709 传 engineCard ?? version）
 *
 *   uH  @255715  附件芯片入口（透传 Own @255719）：
 *                  image → Soe 胶囊（缩略图 + 尺寸 meta，点击开全屏预览弹层）
 *                  document → Soe 胶囊（文档图标，onClick=Mkt 下载）
 *                  Own 预览弹层经 Jb=createPortal 挂 document.body；
 *                  Esc/遮罩点击/关叉关闭；CR @255588 注册焦点作用域
 *   Soe @255438  附件胶囊（b5=lcdCYQ 模块；image/document/selection 图标）
 *
 * CSS 模块：Nw = uq5aLg（toolUse/toolResult/toolReference/unknownContent/
 * mentionChip/contentError）、b5 = lcdCYQ（胶囊）、hm = vRjSkQ（预览弹层）
 * —— 单行对象，未入 styles.ts，本地内联。
 *
 * hooks 语义：ju=React.memo  m/k=createElement  xR=错误边界  Z=useEffect
 *           B=useState  G=useRef  ut=useCallback  ni=useLayoutEffect
 *           CR=焦点作用域注册  Jb=createPortal  me=Fragment
 */

import {
  Component,
  Fragment,
  memo,
  createElement,
  useCallback,
  useEffect,
  useLayoutEffect as ni,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { MarkdownIc as IcReal, F7n } from "./MarkdownRenderer";
import type { HostContext } from "./MessageRow";
import { ThinkingBlock, ThinkingNarration } from "./ThinkingBlock";
import { registerContentBlockRenderer, StoreSignal } from "../store";
// kse @269756 调用点 —— 工具卡本体（./ToolCard 完整还原 @269669）
import { ToolCard } from "./ToolCard";

/* 单行样式模块：Nw（uq5aLg） */
/** ay @266282 —— markdown 模块（-a7MRw，节选核心键；完整 22 键见 index.css） */
const ay = {
  root: "root_-a7MRw",
  katex: "katex_-a7MRw",
  "katex-mathml": "katex-mathml_-a7MRw",
  "katex-display": "katex-display_-a7MRw",
  base: "base_-a7MRw",
  tag: "tag_-a7MRw",
  "vscode-high-contrast": "vscode-high-contrast_-a7MRw",
  colorbox: "colorbox_-a7MRw",
  codeBlockWrapper: "codeBlockWrapper_-a7MRw",
  copyButton: "copyButton_-a7MRw",
} as const;

const Nw = {
  toolUse: "toolUse_uq5aLg",
  toolResult: "toolResult_uq5aLg",
  toolReference: "toolReference_uq5aLg",
  unknownContent: "unknownContent_uq5aLg",
  mentionChip: "mentionChip_uq5aLg",
  contentError: "contentError_uq5aLg",
} as const;

/* ------------------------------------------------------------------ */
/* uH @255715 —— 附件芯片（image/document；缩略图 + 全屏预览弹层）        */
/* ------------------------------------------------------------------ */

/** b5 @255427 —— 附件胶囊样式模块（lcdCYQ；单行对象本地内联） */
const b5 = {
  pill: "pill_lcdCYQ",
  icon: "icon_lcdCYQ",
  thumbIcon: "thumbIcon_lcdCYQ",
  label: "label_lcdCYQ",
  meta: "meta_lcdCYQ",
  removeButton: "removeButton_lcdCYQ",
  removeIcon: "removeIcon_lcdCYQ",
} as const;

/** hm @255478 —— 预览弹层样式模块（vRjSkQ；thumbnailAttachment/thumbnail 供外部使用） */
const hm = {
  thumbnailAttachment: "thumbnailAttachment_vRjSkQ",
  thumbnail: "thumbnail_vRjSkQ",
  previewOverlay: "previewOverlay_vRjSkQ",
  previewContainer: "previewContainer_vRjSkQ",
  previewImage: "previewImage_vRjSkQ",
  previewCloseButton: "previewCloseButton_vRjSkQ",
  previewCloseIcon: "previewCloseIcon_vRjSkQ",
} as const;

/** 24px outline 图标公共属性（heroicons Vt=forwardRef 包装的 1:1 等价） */
const svg24Attrs = {
  xmlns: "http://www.w3.org/2000/svg",
  fill: "none",
  viewBox: "0 0 24 24",
  strokeWidth: 1.5,
  stroke: "currentColor",
  "aria-hidden": true,
  "data-slot": "icon",
} as const;

/** m7e @255372 —— image 胶囊图标（Cwn 照片） */
function ImageIconChip({ className }: { className?: string }): ReactNode {
  return (
    <svg {...svg24Attrs} className={className}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
      />
    </svg>
  );
}

/** h7e @255288 —— document 胶囊图标（bwn 折角文档） */
function DocumentIconChip({ className }: { className?: string }): ReactNode {
  return (
    <svg {...svg24Attrs} className={className}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
      />
    </svg>
  );
}

/** d7e @255227 —— selection 胶囊图标（pwn 代码括号） */
function SelectionIconChip({ className }: { className?: string }): ReactNode {
  return (
    <svg {...svg24Attrs} className={className}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5"
      />
    </svg>
  );
}

/** eu @254951 —— 关叉小图标（Kxn 20px 实心 X） */
function CloseIcon20({ className }: { className?: string }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" data-slot="icon" className={className}>
      <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
    </svg>
  );
}

/** CR @255588 —— 焦点作用域注册（深层 focus-scope 栈 Ioe/dH 的本地最小等价） */
const focusScopes: Array<React.RefObject<HTMLElement | null>> = [];
function CR(ref: React.RefObject<HTMLElement | null>, active: boolean | undefined | null): void {
  ni(() => {
    if (!active) return;
    focusScopes.push(ref);
    return () => {
      const at = focusScopes.indexOf(ref);
      if (at !== -1) focusScopes.splice(at, 1);
    };
  }, [ref, active]);
}

/** Soe @255438 —— 附件胶囊（kind=image|document|selection；缩略图/图标 + label/meta + 移除钮） */
function Soe({
  kind,
  label,
  meta,
  thumbnailUrl,
  title,
  onClick,
  onRemove,
}: {
  kind: "image" | "document" | "selection";
  label: string;
  meta?: string;
  thumbnailUrl?: string;
  title?: string;
  onClick?: () => void;
  onRemove?: () => void;
}): ReactNode {
  const Icon = { image: ImageIconChip, document: DocumentIconChip, selection: SelectionIconChip }[kind];
  return (
    <div
      className={b5.pill}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {thumbnailUrl ? <img src={thumbnailUrl} alt="" className={b5.thumbIcon} /> : <Icon className={b5.icon} />}
      <span className={b5.label} title={title ?? label}>
        {label}
      </span>
      {meta && <span className={b5.meta}>{meta}</span>}
      {onRemove && (
        <button
          type="button"
          className={b5.removeButton}
          title="Remove attachment"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          <CloseIcon20 className={b5.removeIcon} />
        </button>
      )}
    </div>
  );
}

/** Own @255719 —— 芯片本体：image 且有 dataUrl 时点击开全屏预览（Esc/遮罩/关叉关闭），否则透传 onClick */
function Own({
  label,
  type,
  dataUrl,
  onRemove,
  onClick,
}: {
  label: string;
  type: "image" | "document";
  dataUrl?: string;
  onRemove?: () => void;
  onClick?: () => void;
}): ReactNode {
  const isImage = type === "image";
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dims, setDims] = useState<string | undefined>(undefined);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  CR(previewRef, previewOpen && Boolean(dataUrl));
  useEffect(() => {
    // image 芯片：加载后记录 naturalWidth×naturalHeight 作为 meta
    if (!isImage || !dataUrl) return;
    const img = new Image();
    img.onload = () => {
      setDims(`${img.naturalWidth}×${img.naturalHeight}`);
    };
    img.src = dataUrl;
  }, [isImage, dataUrl]);
  const closePreview = useCallback(() => {
    setPreviewOpen(false);
  }, []);
  useEffect(() => {
    // 预览打开：聚焦关叉 + Esc 捕获阶段关闭
    if (!previewOpen) return;
    closeButtonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closePreview();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [previewOpen, closePreview]);
  return (
    <>
      <Soe
        kind={isImage ? "image" : "document"}
        label={label}
        meta={isImage ? dims : undefined}
        thumbnailUrl={isImage ? dataUrl : undefined}
        onClick={isImage && dataUrl ? () => setPreviewOpen(true) : onClick}
        onRemove={onRemove}
      />
      {previewOpen &&
        dataUrl &&
        createPortal(
          <div
            className={hm.previewOverlay}
            onClick={(e) => {
              if (e.target === e.currentTarget) closePreview();
            }}
          >
            <div ref={previewRef} className={hm.previewContainer} role="dialog" aria-label={label} tabIndex={-1}>
              <img src={dataUrl} alt={label} className={hm.previewImage} />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closePreview}
                className={hm.previewCloseButton}
                title="Close preview (Esc)"
              >
                <CloseIcon20 className={hm.previewCloseIcon} />
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** uH @255715 —— 附件芯片入口（原体为对 Own 的透传）
 *  2026-11-17 起导出：placeholders.ts re-export 本体（自引用别名 UH 同名解析） */
export function uH({
  label,
  type,
  dataUrl,
  onRemove,
  onClick,
}: {
  label: string;
  type: "image" | "document";
  dataUrl?: string;
  onRemove?: () => void;
  onClick?: () => void;
}): ReactNode {
  return <Own label={label} type={type} dataUrl={dataUrl} onRemove={onRemove} onClick={onClick} />;
}
/** AEt @266672-266673 —— 纯文本 span（dir=auto），@mention 芯片化：
 *  原体 m("span", { dir: "auto", children: F7n(e, t) })，F7n @266684
 *  把 @path 渲染成 mentionChip_uq5aLg 芯片（title "Open ${c}"、点击/回车
 *  → fileOpener.open）。F7n 真身复用 ./MarkdownRenderer（本文件不改其本体）；
 *  调用点 @305935（用户附件 60px 预览 GLe 内 m(z7, {plainText:!0})）。 */
const AEt = ({ text, context }: { text: string; context: HostContext }) => (
  <span dir="auto">{F7n(text, context)}</span>
);
// SEt → ThinkingNarration（./ThinkingBlock）已还原
// DEt → ThinkingBlock（./ThinkingBlock）已还原
/** sH @254878 —— Wxn 20px 实心警告三角（ewn 错误卡图标） */
function WarningTriangle20({ className }: { className?: string }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" data-slot="icon" className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
      />
    </svg>
  );
}
/** G_ @254982 —— 排障链接（ewn 错误卡内；ChatAreaParts/AuthScreen 有同源副本） */
function TroubleshootingLink(): ReactNode {
  return (
    <a style={{ color: "inherit" }} href="https://code.claude.com/docs/en/vs-code#troubleshooting">
      Troubleshooting resources
    </a>
  );
}
/** ewn @255014 —— 内容渲染失败错误卡（Nw.contentError 内容区 + sH 图标 +
 *  h2 aria-level=6 + 重启提示 + 排障链接 + p>code ["Error rendering content: ",
 *  message || "Unknown"]） */
function ContentErrorCard({ message }: { message?: string }): ReactNode {
  return (
    <div className={Nw.contentError}>
      <WarningTriangle20 />
      <h2 aria-level={6}>Something went wrong</h2>
      <p>Re-launch the extension to continue.</p>
      <TroubleshootingLink />
      <p>
        <code>Error rendering content: {message || "Unknown"}</code>
      </p>
    </div>
  );
}
/** xR @254989 —— 错误边界：子树抛错 → 渲染 ewn 错误卡（非静默占位）。
 *  重置条件 @255000-255006：hasError && prevState.hasError &&
 *  !Object.is(prevProps.resetKey, props.resetKey) → 清错误态重渲子树 */
class ErrorBoundary extends Component<
  { children?: ReactNode; resetKey?: unknown; onError?: () => void },
  { hasError: boolean; error?: unknown }
> {
  constructor(props: { children?: ReactNode; resetKey?: unknown; onError?: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(error: unknown): { hasError: boolean; error: unknown } {
    return { hasError: true, error };
  }
  componentDidCatch(error: unknown, info: unknown): void {
    console.error("Error rendering content:", error, info);
    this.props.onError?.();
  }
  componentDidUpdate(prevProps: { resetKey?: unknown }, prevState: { hasError: boolean }): void {
    // 原 F9n：engineCard/version 变化（Object.is 判定）→ 重置子树
    if (this.state.hasError && prevState.hasError && !Object.is(prevProps.resetKey, this.props.resetKey)) {
      this.setState({ hasError: false, error: void 0 });
    }
  }
  render(): ReactNode {
    if (this.state.hasError) {
      return <ContentErrorCard message={(this.state.error as { message?: string } | undefined)?.message} />;
    }
    return this.props.children;
  }
}
const xR = ErrorBoundary;
/** Mkt @255711 —— 附件下载（B9n document 分支 @269744 调用） */
const Mkt = (dataUrl: string, name: string) => {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = name;
  a.click();
};

/** content 构造器（原符号 ca @186724 —— 由 block 构造消息块；tool_result
 *  嵌套块 @269782 用 new ca(c) 包裸 content）。version getter @186770
 *  原体返回 revision（新建实例恒 0）——嵌套 xR 边界 resetKey 的来源 */
class ContentBlockCtor {
  content: Record<string, unknown>;
  /** 原体 ca @186724 三信号盒构造缺省:toolResultSignal=Le()/progressSignal=Le([])/
   *  questionReplaySignal=Le()——O9n @269699-269704 直接访问依赖它们恒存在 */
  toolResult: { value: unknown } = new StoreSignal<unknown>(undefined);
  progress: { value: unknown } = new StoreSignal<unknown[]>([]);
  questionReplay: { value: unknown } = new StoreSignal<unknown>(undefined);
  constructor(content: Record<string, unknown>) {
    this.content = content;
  }
  get version(): number {
    return 0;
  }
}

/** yoe @254603 —— tool_reference 判定 */
function isToolReference(c: unknown): c is { type: "tool_reference"; tool_name: string } {
  return (
    typeof c === "object" &&
    c !== null &&
    "type" in c &&
    (c as { type: string }).type === "tool_reference"
  );
}

/** F5 @266601 —— thinking 块可见（正文+签名，签名解码缓存；解码==="narration" 才可见） */
const zEe = new WeakMap<object, unknown>();
function thinkingVisible(l: { thinking?: string; signature?: string }): boolean {
  if (!l.thinking?.trim() || !l.signature) return false;
  let decoded: unknown;
  if (zEe.has(l)) decoded = zEe.get(l);
  else {
    decoded = CEt(l.signature);
    zEe.set(l, decoded);
  }
  return decoded === "narration";
}

/* ── 签名 protobuf 解码（原 FEe/I7n/dse/_Et/CEt @5181xxx-5182xxx） ── */
const E7n = new TextDecoder("utf-8", { ignoreBOM: true });
const L7n = 2, T7n = 1, R7n = 8;
const yEt = "narration", xEt = "summarized", wEt = "summary";

/** FEe —— varint 读取（最多 10 字节） */
function FEe(bytes: Uint8Array, offset: number): { value: number; next: number } | undefined {
  let value = 0, multiplier = 1;
  for (let o = 0; o < 10; o++) {
    const pos = offset + o;
    if (pos >= bytes.length) return;
    const b = bytes[pos]!;
    value += (b & 127) * multiplier;
    if ((b & 128) === 0) return { value, next: pos + 1 };
    multiplier *= 128;
  }
  return;
}

/** I7n —— protobuf 字段遍历（wire type 0/1/2/5） */
function I7n(
  bytes: Uint8Array,
  handlers: { onVarint?: (field: number, value: number) => void; onBytes?: (field: number, chunk: Uint8Array) => void },
): boolean {
  let n = 0;
  while (n < bytes.length) {
    const head = FEe(bytes, n);
    if (head === undefined) return false;
    const field = Math.floor(head.value / 8);
    const wire = head.value & 7;
    n = head.next;
    switch (wire) {
      case 0: {
        const v = FEe(bytes, n);
        if (v === undefined) return false;
        n = v.next;
        handlers.onVarint?.(field, v.value);
        break;
      }
      case 1:
        if (n + 8 > bytes.length) return false;
        n += 8;
        break;
      case 2: {
        const lenHead = FEe(bytes, n);
        if (lenHead === undefined || lenHead.value > bytes.length - lenHead.next) return false;
        n = lenHead.next + lenHead.value;
        handlers.onBytes?.(field, bytes.subarray(lenHead.next, n));
        break;
      }
      case 5:
        if (n + 4 > bytes.length) return false;
        n += 4;
        break;
      default:
        return false;
    }
  }
  return true;
}

/** dse —— 取指定字段号的首个 bytes 字段 */
function dse(bytes: Uint8Array, field: number): Uint8Array | undefined {
  let out: Uint8Array | undefined;
  I7n(bytes, { onBytes(f, chunk) { if (f === field) out = chunk; } });
  return out;
}

/** _Et —— 字段 bytes 按 UTF-8 解码 */
function _Et(bytes: Uint8Array, field: number): string | undefined {
  const chunk = dse(bytes, field);
  return chunk === undefined ? undefined : E7n.decode(chunk);
}

/** CEt @5181853 —— 签名 base64 → atob → 字段2 → 字段1 → 字段8 文本 */
export function CEt(signature: string): string | undefined {
  let binary: string;
  try {
    binary = atob(signature);
  } catch {
    return;
  }
  const bytes = new Uint8Array(binary.length);
  for (let r = 0; r < binary.length; r++) bytes[r] = binary.charCodeAt(r);
  const inner = dse(bytes, L7n);
  if (inner === undefined) return;
  const inner2 = dse(inner, T7n);
  if (inner2 === undefined) return;
  return _Et(inner2, R7n);
}

/* JSX 大写别名 */
/** kse @269756 调用点适配 —— ToolCard（./ToolCard，props 同形：content/context/engineCard） */
const Kse = ToolCard as (props: {
  content: MessageBlock;
  context: HostContext;
  engineCard?: unknown;
}) => ReactNode;
const UH = uH, XR = xR;
export const IC = IcReal;

/* ------------------------------------------------------------------ */
/* 内容块类型                                                           */
/* ------------------------------------------------------------------ */

export interface MessageBlock {
  key?: string;
  isPartial?: boolean;
  durationMillis?: number;
  narrationHint?: string;
  version?: unknown;
  /** 原体 ca @186724 三信号盒恒存在(toolResultSignal=Le()/progressSignal=Le([])/
   *  questionReplaySignal=Le())——B9n @269756 与 O9n @269699-269704 直接访问依赖必选 */
  toolResult: { value?: unknown };
  progress: { value?: unknown };
  questionReplay: { value?: unknown };
  content:
    | { type: "text"; text: string }
    | { type: "image"; source?: { type: string; media_type: string; data: string } }
    | { type: "document"; title?: string; source?: { type: string; media_type: string; data: string } }
    | { type: "tool_use"; id?: string; name: string; [k: string]: unknown }
    | { type: "tool_result"; content: unknown }
    | { type: "thinking"; thinking: string; signature?: string }
    | { type: "tool_reference"; tool_name: string }
    | { type: "fallback" }
    | { type: string; [k: string]: unknown };
  [k: string]: unknown;
}

export interface ContentBlockProps {
  content: MessageBlock;
  context: HostContext;
  plainText?: boolean;
  areThinkingBlocksExpanded?: boolean;
  setAreThinkingBlocksExpanded?: (v: boolean) => void;
  liveThinkingTokenEstimate?: { readonly value?: number } | number;
  engineCard?: unknown;
}

/* ------------------------------------------------------------------ */
/* B9n @269715 —— 内容块分派                                            */
/* ------------------------------------------------------------------ */

function ContentBlockInner({
  content,
  context,
  plainText,
  areThinkingBlocksExpanded,
  setAreThinkingBlocksExpanded,
  liveThinkingTokenEstimate,
  engineCard,
}: ContentBlockProps): ReactNode {
  const inner = content.content;

  // tool_reference → code 徽标
  if (isToolReference(inner)) {
    return (
      <div className={Nw.toolReference}>
        <code>{inner.tool_name}</code>
      </div>
    );
  }

  if (content.content.type === "text") {
    const text = (content.content as { type: "text"; text: string }).text;
    if (plainText) return <AEt text={text || ""} context={context} />;
    return (
      <IC
        content={text || ""}
        context={context}
        streaming={content.isPartial ? "settledBlocks" : undefined}
      />
    );
  } else if (content.content.type === "image") {
    const img = content.content as { source?: { type: string; media_type: string; data: string } };
    if (img.source?.type === "base64") {
      const dataUrl = `data:${img.source.media_type};base64,${img.source.data}`;
      const name = `image.${img.source.media_type.split("/")[1] || "image"}`;
      return <UH label={name} type="image" dataUrl={dataUrl} />;
    }
    return null;
  } else if (content.content.type === "document") {
    const doc = content.content as {
      title?: string;
      source?: { type: string; media_type: string; data: string };
    };
    if (doc.source?.type === "base64" || doc.source?.type === "text") {
      let dataUrl: string;
      const title = doc.title || "Document";
      if (doc.source.type === "base64") {
        dataUrl = `data:${doc.source.media_type};base64,${doc.source.data}`;
      } else {
        // text 来源：UTF-8 → base64（原用 Buffer/Et）
        const b64 = btoa(unescape(encodeURIComponent(doc.source.data)));
        dataUrl = `data:${doc.source.media_type};base64,${b64}`;
      }
      return <UH label={title} type="document" onClick={() => Mkt(dataUrl, title)} />;
    }
    return null;
  } else if (content.content.type === "tool_use") {
    // 部分流式且无结果时不渲染(原体 B9n @269756 直接访问,无可选链)
    if (content.isPartial && !content.toolResult.value) return null;
    return (
      <div className={Nw.toolUse}>
        <Kse content={content} context={context} engineCard={engineCard} />
      </div>
    );
  } else if (content.content.type === "tool_result") {
    const result = content.content as { content: unknown };
    return (
      <div className={Nw.toolResult}>
        {typeof result.content === "string" ? (
          <pre>{result.content || "0"}</pre>
        ) : Array.isArray(result.content) ? (
          <div>
            {result.content
              .filter((c) => (c as { type: string }).type !== "tool_reference")
              .map((c, d) => (
                /* 原体 @269779-269789 —— 每块 m(z7, {...}, d)：经 z7 @269706
                 * → F9n memo（ju=React.memo）+ 独立 xR 边界，单块崩只换该块；
                 * z7 透传 content.version 作 resetKey（此处经 ContentBlockCtor
                 * 的 version getter @186770 → 0，与原体新建 ca 一致） */
                <ContentBlock
                  key={d}
                  content={new ContentBlockCtor(c as Record<string, unknown>) as never}
                  context={context}
                  plainText={plainText}
                  areThinkingBlocksExpanded={areThinkingBlocksExpanded}
                  setAreThinkingBlocksExpanded={setAreThinkingBlocksExpanded}
                />
              ))}
          </div>
        ) : null}
      </div>
    );
  } else if (content.content.type === "fallback") {
    return null;
  } else if (content.content.type === "thinking") {
    const th = content.content as { thinking: string; signature?: string };
    if (thinkingVisible(th)) {
      return <ThinkingNarration thinking={th.thinking} hint={content.narrationHint as string | undefined} context={context} />;
    }
    return (
      <ThinkingBlock
        thinkingBlock={th}
        context={context}
        isExpanded={areThinkingBlocksExpanded}
        onToggle={setAreThinkingBlocksExpanded}
        isCurrentlyThinking={content.isPartial}
        durationMillis={content.durationMillis as number | null | undefined}
        liveThinkingTokenEstimate={
          typeof liveThinkingTokenEstimate === "number"
            ? { value: liveThinkingTokenEstimate }
            : liveThinkingTokenEstimate
        }
      />
    );
  }

  return (
    <div className={Nw.unknownContent}>
      Unsupported content type: <code>{String(content.content.type)}</code>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* F9n @269710 —— memo + 错误边界（engineCard/version 重置）             */
/* ------------------------------------------------------------------ */

export const ContentBlock = memo(function ContentBlock(props: ContentBlockProps): ReactNode {
  return (
    <XR resetKey={props.engineCard ?? props.content.version}>
      <ContentBlockInner {...props} />
    </XR>
  );
});
ContentBlock.displayName = "ContentBlock(z7/F9n)";


// ── 自注册:store 的 ctx.renderContent 经本组件渲染工具结果内容块
// (原 z7/F9n @269706;注册放模块尾以避免求值期依赖)──
registerContentBlockRenderer((props: Record<string, unknown>) =>
  createElement(ContentBlock, {
    content: props.content as never,
    context: props.context as never,
  }),
);
