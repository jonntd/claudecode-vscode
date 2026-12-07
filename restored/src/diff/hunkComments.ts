/**
 * hunkComments —— proposed diff 的 hunk 级评审（原始符号: 58652-59647 区间）。
 *
 * 业务逻辑：
 *   1. 每个 Claude Code proposed diff 文档（scheme=FS_RIGHT）登记一个 hunk 会话
 *      （原始内容 + 已接受集合 + 输出通道）。
 *   2. 用 jsdiff structuredPatch 计算 original→current 的 hunk 列表（150ms 超时，>100 hunk 放弃），
 *      未接受的 hunk 在编辑器左缘画 2px 装饰条。
 *   3. acceptHunk：标记已接受（identity = JSON([originalLines, currentLines])）。
 *      rejectHunk：把该 hunk 反向 patch 回当前文档（WorkspaceEdit 最小区间替换）。
 *   4. comment thread 形式（id "claude-code-hunks"，"Claude Code proposed changes"）
 *      在 hunk 行挂空 thread，contextValue 编码 "hunk:<startLine>:<lineCount>"，
 *      供 FromBar 命令（acceptProposedHunkFromBar 等）定位。
 *
 * 命名对照：
 *   Sc→hunkSessions  xS→hunkIdentity  sOe→convertEol  aOe→parseHunks(结构化补丁)
 *   o9t→hunkAtLine  F9→hunkBarLine  $9→hunkAtOrBefore  lOe→reverseHunkPatch
 *   cOe→minimalReplaceSpan  uOe→allAccepted  dOe→modifiedDecoration(单例)
 *   B9→ensureHunks(缓存)  mOe→pendingHunks  hOe→registerHunkSession  gOe→editorsForUri
 *   _Oe/AS→onHunksChanged emitter/fire  bOe→barsForEditor  TS→paintEditor
 *   H9→hunkContextKey  a9t→hunkFromContext  SOe→resolveHunkTarget
 *   EOe→reportReviewProgress  pOe→acceptHunk  fOe→rejectHunk  vOe→registerHunkCommands
 *   l9t→COMMENT_CONTROLLER_ID(=constants.HUNK_COMMENT_CONTROLLER_ID)  c9t→THREAD_LABEL
 *   wOe→registerHunkCommentController  O9→GutterBarRegistry
 *   xOe→applyMultiEdits  u9t→replaceOnce  COe→normalizeCrlf  AOe→hasRealEdits
 *   j9→editsToHunkEdits  d9t→hunksToEdits  f9t→computeHunks  p9t→DIFF_CONTEXT_LINES(=3)
 *   uA→diff.structuredPatch(注入)  L9→diff.applyPatch(注入)  kg→SCHEME.FS_RIGHT
 */

import * as vscode from "vscode";
import { SCHEME, HUNK_COMMENT_CONTROLLER_ID } from "../constants";

// ---------------------------------------------------------------------------
// diff 引擎注入（vendor jsdiff 的 structuredPatch / applyPatch）
// ---------------------------------------------------------------------------

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[];
}

export interface DiffEngine {
  /** jsdiff structuredPatch(oldFile, newFile, oldStr, newStr, oldHeader, newHeader, options) */
  structuredPatch(
    oldFile: string,
    newFile: string,
    oldStr: string,
    newStr: string,
    oldHeader: string | undefined,
    newHeader: string | undefined,
    options: { context: number; timeout?: number; ignoreWhitespace?: boolean },
  ): { hunks: DiffHunk[] } | undefined;
  /** jsdiff applyPatch(source, patch)：失败返回 false */
  applyPatch(source: string, patch: unknown): string | false;
}

// ---------------------------------------------------------------------------
// hunk 会话（原始 hOe/Sc/hOe 的 Disposable）
// ---------------------------------------------------------------------------

export interface HunkSession {
  originalContents: string;
  acceptedIdentities: Set<string>;
  output: HunkOutput;
  // —— 以下为派生缓存（原始 B9 内联于会话对象） ——
  original?: { eol: string; text: string };
  cache?: { version: number; hunks?: ParsedHunk[] };
  timedOut?: boolean;
}

export interface HunkOutput {
  info(...parts: unknown[]): void;
}

const hunkSessions = new Map<string, HunkSession>();
const HUNK_DIFF_TIMEOUT_MS = 150;
const MAX_HUNKS = 100;

/** `xS`：hunk 身份（内容对唯一标识，用于"已接受"判定） */
export function hunkIdentity(hunk: ParsedHunk): string {
  return JSON.stringify([hunk.originalLines, hunk.currentLines]);
}

/** `sOe`：按目标 EOL 转换原始内容 */
function convertEol(text: string, eol: string): string {
  const normalized = text.replace(/\r\n/g, "\n");
  return eol === "\n" ? normalized : normalized.replace(/\n/g, "\r\n");
}

/** 解析后的 hunk（含行数组与删除行后的锚点行内容） */
export interface ParsedHunk {
  startLine: number;
  lineCount: number;
  originalLines: string[];
  currentLines: string[];
  lineAfter?: string;
  raw: DiffHunk;
}

/** `aOe`：structuredPatch 输出 → ParsedHunk 列表 */
export function parseHunks(originalText: string, currentText: string, diff: DiffEngine, options?: { timeoutMs?: number }): ParsedHunk[] | undefined {
  const patch = diff.structuredPatch("a", "a", originalText, currentText, undefined, undefined, {
    context: 0,
    timeout: options?.timeoutMs ?? Infinity,
  });
  if (!patch) return undefined;
  let lastNewLineCache: string[] | undefined;
  return patch.hunks.map((hunk) => {
    const originalLines: string[] = [];
    const currentLines: string[] = [];
    for (const line of hunk.lines) {
      if (line.startsWith("\\")) continue;
      if (line.startsWith("-")) originalLines.push(line.slice(1));
      else if (line.startsWith("+")) currentLines.push(line.slice(1));
      else {
        originalLines.push(line.slice(1));
        currentLines.push(line.slice(1));
      }
    }
    const startLine = Math.max(0, hunk.newStart - 1);
    let lineAfter: string | undefined;
    if (hunk.newLines === 0) {
      lastNewLineCache ??= currentText.split("\n");
      lineAfter = lastNewLineCache[startLine];
    }
    return { startLine, lineCount: hunk.newLines, originalLines, currentLines, lineAfter, raw: hunk };
  });
}

/** `o9t`：光标行所在 hunk（空 hunk 仅匹配起始行） */
function hunkAtLine(hunks: ParsedHunk[], line: number): ParsedHunk | undefined {
  return hunks.find((hunk) => (hunk.lineCount === 0 ? hunk.startLine === line : line >= hunk.startLine && line < hunk.startLine + hunk.lineCount));
}

/** `F9`：装饰条所在行（空 hunk 在其前一行） */
export function hunkBarLine(hunk: ParsedHunk): number {
  return hunk.lineCount === 0 ? Math.max(0, hunk.startLine - 1) : hunk.startLine + hunk.lineCount - 1;
}

/** `$9`：优先"空 hunk 且 barLine==line"，否则光标行 hunk */
function hunkAtOrBefore(hunks: ParsedHunk[], line: number): ParsedHunk | undefined {
  return hunks.find((hunk) => hunk.lineCount === 0 && hunkBarLine(hunk) === line) ?? hunkAtLine(hunks, line);
}

/** `lOe`：单个 hunk 的反向补丁（当前文档行必须仍与 hunk.currentLines 匹配） */
function reverseHunkPatch(currentText: string, hunk: ParsedHunk, diff: DiffEngine): string | undefined {
  const lines = currentText.split("\n");
  if (hunk.lineCount === 0) {
    if (hunk.startLine > lines.length || lines[hunk.startLine] !== hunk.lineAfter) return undefined;
  } else {
    const current = lines.slice(hunk.startLine, hunk.startLine + hunk.lineCount);
    if (current.length !== hunk.currentLines.length || current.some((line, i) => line !== hunk.currentLines[i])) return undefined;
  }
  const reversed: DiffHunk = {
    oldStart: hunk.raw.newStart,
    oldLines: hunk.raw.newLines,
    newStart: hunk.raw.oldStart,
    newLines: hunk.raw.oldLines,
    lines: hunk.raw.lines.map((line) => {
      if (line.startsWith("+")) return "-" + line.slice(1);
      if (line.startsWith("-")) return "+" + line.slice(1);
      return line;
    }),
  };
  const applied = diff.applyPatch(currentText, {
    hunks: [reversed],
    oldFileName: "a",
    newFileName: "a",
    oldHeader: "",
    newHeader: "",
  });
  return applied === false ? undefined : applied;
}

/** `cOe`：两文本的最小替换区间（公共前/后缀剥离） */
function minimalReplaceSpan(before: string, after: string): { startOffset: number; endOffset: number; replacement: string } {
  let start = 0;
  const limit = Math.min(before.length, after.length);
  while (start < limit && before[start] === after[start]) start++;
  let end = 0;
  while (end < limit - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return { startOffset: start, endOffset: before.length - end, replacement: after.slice(start, after.length - end) };
}

/** `uOe`：全部 hunk 均已接受 */
function allAccepted(hunks: ParsedHunk[], accepted: Set<string>): boolean {
  return hunks.every((hunk) => accepted.has(hunkIdentity(hunk)));
}

// ---------------------------------------------------------------------------
// 装饰条与同步（原始 dOe/B9/mOe/hOe/gOe/_Oe/AS/bOe/TS/paint）
// ---------------------------------------------------------------------------

let modifiedDecoration: vscode.TextEditorDecorationType | undefined;
function getModifiedDecoration(): vscode.TextEditorDecorationType {
  modifiedDecoration ??= vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    borderWidth: "0 0 0 2px",
    borderStyle: "solid",
    borderColor: new vscode.ThemeColor("editorGutter.modifiedBackground"),
  });
  return modifiedDecoration;
}

/** `B9`：按 document.version 缓存 hunk 计算（超时/超量标记放弃） */
function ensureHunks(session: HunkSession, document: vscode.TextDocument, diff: DiffEngine): ParsedHunk[] | undefined {
  if (session.timedOut) return undefined;
  if (session.cache?.version !== document.version) {
    const eol = document.eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n";
    if (session.original?.eol !== eol) {
      session.original = { eol, text: convertEol(session.originalContents, eol) };
    }
    const parsed = parseHunks(session.original.text, document.getText(), diff, { timeoutMs: HUNK_DIFF_TIMEOUT_MS });
    if (!parsed) session.timedOut = true;
    session.cache = { version: document.version, hunks: parsed && parsed.length <= MAX_HUNKS ? parsed : undefined };
  }
  return session.cache.hunks;
}

/** `mOe`：尚未接受的 hunk */
function pendingHunks(session: HunkSession, document: vscode.TextDocument, diff: DiffEngine): ParsedHunk[] {
  return (ensureHunks(session, document, diff) ?? []).filter((hunk) => !session.acceptedIdentities.has(hunkIdentity(hunk)));
}

const onHunksChangedEmitter = new vscode.EventEmitter<void>();
/** `yOe/AS`：hunk 状态变化广播（comment controller 同步用） */
export const onHunksChanged = onHunksChangedEmitter.event;
function fireHunksChanged(): void {
  onHunksChangedEmitter.fire();
}

function editorsForUri(uri: string): vscode.TextEditor[] {
  return vscode.window.visibleTextEditors.filter((editor) => editor.document.uri.toString() === uri);
}

/** `hOe`（@59356-59373）：登记会话；返回注销 Disposable（失败/注销文案逐字）。
 *  [还原注] 第四参 diff 为还原层的显式注入（原 hOe 的 TS/AS 读模块级注入的 diff）；
 *  kOe@59694 的调用点见 bundle 59765 `w.push(hOe(E, _, e))` —— wiring 侧
 *  restoreOpenDiffView 以 registerHunkSession(rightUri, originalText, output, jsdiffEngine)
 *  顶替 no-op registerRightFileHunkSession（wiring.ts:1533）。 */
export function registerHunkSession(uri: vscode.Uri, originalContents: string, output: HunkOutput, diff: DiffEngine): vscode.Disposable {
  const key = uri.toString();
  const session: HunkSession = { originalContents, acceptedIdentities: new Set(), output };
  try {
    hunkSessions.set(key, session);
    paintEditor(key, diff);
    fireHunksChanged();
  } catch (error) {
    if (hunkSessions.get(key) === session) hunkSessions.delete(key);
    output.info("hunk_session_register_failed", key, String(error));
  }
  return new vscode.Disposable(() => {
    if (hunkSessions.get(key) === session) {
      hunkSessions.delete(key);
      try {
        paintEditor(key, diff);
        fireHunksChanged();
      } catch {}
    }
  });
}

/** `bOe`：某编辑器可见的装饰条列表（同 hunk 多条带 #序号 key） */
export function barsForEditor(editor: vscode.TextEditor, diff: DiffEngine): Array<{ key: string; startLine: number; lineCount: number; barLine: number }> {
  const session = hunkSessions.get(editor.document.uri.toString());
  if (!session) return [];
  const seen = new Map<string, number>();
  return pendingHunks(session, editor.document, diff).map((hunk) => {
    const identity = hunkIdentity(hunk);
    const ordinal = seen.get(identity) ?? 0;
    seen.set(identity, ordinal + 1);
    return { key: identity + "#" + ordinal, startLine: hunk.startLine, lineCount: hunk.lineCount, barLine: hunkBarLine(hunk) };
  });
}

/** `TS`：重画某文档全部可见编辑器的装饰条 */
function paintEditor(uri: string, diff: DiffEngine): void {
  const session = hunkSessions.get(uri);
  for (const editor of editorsForUri(uri)) {
    if (!session) {
      editor.setDecorations(getModifiedDecoration(), []);
      continue;
    }
    editor.setDecorations(
      getModifiedDecoration(),
      pendingHunks(session, editor.document, diff).map((hunk) => {
        const start = hunk.startLine;
        const end = hunk.lineCount === 0 ? start : start + hunk.lineCount - 1;
        return new vscode.Range(start, 0, end, 0);
      }),
    );
  }
}

/** `H9`：thread contextValue 编码 */
function hunkContextKey(hunk: { startLine: number; lineCount: number }): string {
  return "hunk:" + hunk.startLine + ":" + hunk.lineCount;
}

/** `a9t`：从 contextValue（或光标）解析 hunk */
function hunkFromContext(hunks: ParsedHunk[], contextValue: string | undefined, cursorLine: number): ParsedHunk | undefined {
  const match = /^hunk:(\d+):(\d+)$/.exec(contextValue ?? "");
  if (!match) return hunkAtOrBefore(hunks, cursorLine);
  const start = Number(match[1]);
  const count = Number(match[2]);
  return hunks.find((hunk) => hunk.startLine === start && hunk.lineCount === count);
}

interface ResolvedHunkTarget {
  key: string;
  session: HunkSession;
  editor: vscode.TextEditor;
  hunk: ParsedHunk;
}

/** `SOe`：命令参数或光标 → {session, editor, hunk}；未命中给状态栏提示 */
function resolveHunkTarget(argument: unknown, diff: DiffEngine): ResolvedHunkTarget | undefined {
  if (argument && (!(argument instanceof Object) || !("uri" in argument) || !("range" in argument))) return undefined;
  const arg = argument as { uri?: vscode.Uri; range?: vscode.Range; contextValue?: string } | undefined;
  const editor = arg ? editorsForUri(arg.uri!.toString())[0] : vscode.window.activeTextEditor;
  if (!editor) return undefined;
  const key = editor.document.uri.toString();
  const session = editor.document.uri.scheme === SCHEME.FS_RIGHT ? hunkSessions.get(key) : undefined;
  if (!session) {
    vscode.window.setStatusBarMessage("Claude Code: click in the right side of a Claude Code diff first.", 3000);
    return undefined;
  }
  const hunks = ensureHunks(session, editor.document, diff);
  if (!hunks) {
    vscode.window.setStatusBarMessage(
      "Claude Code: this diff has too many changes to review one by one. Use Accept Proposed Changes or Reject Proposed Changes.",
      5000,
    );
    return undefined;
  }
  const hunk = arg ? hunkFromContext(hunks, arg.contextValue, arg.range!.start.line) : hunkAtOrBefore(hunks, editor.selection.active.line);
  if (!hunk) {
    vscode.window.setStatusBarMessage(
      arg ? "Claude Code: that change was edited before it could be decided. Try again." : "Claude Code: no change at the cursor.",
      3000,
    );
    return undefined;
  }
  return { key, session, editor, hunk };
}

/** `EOe`：全部决定完毕时给进度提示 */
function reportReviewProgress(session: HunkSession, editor: vscode.TextEditor, diff: DiffEngine): void {
  const hunks = ensureHunks(session, editor.document, diff);
  if (!hunks || !allAccepted(hunks, session.acceptedIdentities)) return;
  vscode.window.setStatusBarMessage(
    hunks.length === 0
      ? "Claude Code: every change rejected. Reject Proposed Changes or close the diff to finish."
      : "Claude Code: every change reviewed. Accept Proposed Changes to apply them.",
    5000,
  );
}

/** `pOe`：接受 hunk（identity 计入 accepted，重画并广播） */
function acceptHunk(argument: unknown, diff: DiffEngine): void {
  const target = resolveHunkTarget(argument, diff);
  if (!target) return;
  target.session.acceptedIdentities.add(hunkIdentity(target.hunk));
  target.session.output.info("hunk_accepted", target.key, "line", target.hunk.startLine);
  paintEditor(target.key, diff);
  fireHunksChanged();
  reportReviewProgress(target.session, target.editor, diff);
}

/** `fOe`：拒绝 hunk（反向 patch 应用回文档） */
async function rejectHunk(argument: unknown, diff: DiffEngine): Promise<void> {
  const target = resolveHunkTarget(argument, diff);
  if (!target) return;
  const currentText = target.editor.document.getText();
  const reverted = reverseHunkPatch(currentText, target.hunk, diff);
  if (reverted === undefined) {
    target.session.output.info("hunk_revert_stale", target.key);
    vscode.window.setStatusBarMessage("Claude Code: that change was edited before it could be rejected. Try again.", 3000);
    return;
  }
  const span = minimalReplaceSpan(currentText, reverted);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(
    target.editor.document.uri,
    new vscode.Range(target.editor.document.positionAt(span.startOffset), target.editor.document.positionAt(span.endOffset)),
    span.replacement,
  );
  const applied = await vscode.workspace.applyEdit(edit);
  target.session.output.info("hunk_rejected", target.key, "line", target.hunk.startLine, "applied", applied);
  if (!applied) {
    vscode.window.setStatusBarMessage("Claude Code: that change was edited before it could be rejected. Try again.", 3000);
    return;
  }
  target.session.acceptedIdentities.delete(hunkIdentity(target.hunk));
  if (hunkSessions.get(target.key) !== target.session) return;
  paintEditor(target.key, diff);
  fireHunksChanged();
  reportReviewProgress(target.session, target.editor, diff);
}

/** `vOe`：注册 hunk 命令与全局监听（activate 用） */
export function registerHunkCommands(subscriptions: vscode.Disposable[], diff: DiffEngine): void {
  subscriptions.push(
    vscode.commands.registerCommand("claude-vscode.acceptProposedHunk", () => acceptHunk(undefined, diff)),
    vscode.commands.registerCommand("claude-vscode.rejectProposedHunk", () => rejectHunk(undefined, diff)),
    vscode.commands.registerCommand("claude-vscode.acceptProposedHunkFromBar", (argument) => acceptHunk(argument, diff)),
    vscode.commands.registerCommand("claude-vscode.rejectProposedHunkFromBar", (argument) => rejectHunk(argument, diff)),
  );
  subscriptions.push(
    vscode.workspace.onDidChangeTextDocument((event) => {
      const key = event.document.uri.toString();
      if (hunkSessions.has(key)) {
        paintEditor(key, diff);
        fireHunksChanged();
      }
    }),
    vscode.window.onDidChangeVisibleTextEditors(() => {
      for (const key of hunkSessions.keys()) paintEditor(key, diff);
      fireHunksChanged();
    }),
    new vscode.Disposable(() => {
      modifiedDecoration?.dispose();
      modifiedDecoration = undefined;
      onHunksChangedEmitter.dispose();
    }),
  );
}

// ---------------------------------------------------------------------------
// comment thread 形式的装饰条（原始 l9t/c9t/wOe + O9 GutterBarRegistry）
// ---------------------------------------------------------------------------

const THREAD_LABEL = " ";

/** `O9`：bar 注册表（create/update/dispose/isLive/sync/keys/clear/clearAll） */
class GutterBarRegistry {
  private bars = new Map<string, vscode.CommentThread>();

  constructor(private delegate: {
    create(uri: vscode.Uri, bar: { key: string; startLine: number; lineCount: number; barLine: number }): vscode.CommentThread;
    update(thread: vscode.CommentThread, bar: { key: string; startLine: number; lineCount: number; barLine: number }): void;
    dispose(thread: vscode.CommentThread): void;
    isLive(thread: vscode.CommentThread): boolean;
  }) {}

  create(uri: vscode.Uri, bar: { key: string; startLine: number; lineCount: number; barLine: number }): vscode.CommentThread {
    const thread = this.delegate.create(uri, bar);
    this.bars.set(bar.key, thread);
    return thread;
  }

  update(bar: { key: string; startLine: number; lineCount: number; barLine: number }): void {
    const thread = this.bars.get(bar.key);
    if (thread) this.delegate.update(thread, bar);
  }

  dispose(bar: { key: string }): void {
    const thread = this.bars.get(bar.key);
    if (thread) {
      this.bars.delete(bar.key);
      this.delegate.dispose(thread);
    }
  }

  isLive(thread: vscode.CommentThread): boolean {
    return this.delegate.isLive(thread);
  }

  private readonly barUris = new Map<string, string>();

  /** 同步某文档的 bars：新增/更新/移除（仅对账当前 uri 所属的 thread） */
  sync(uri: string, document: vscode.TextDocument, bars: Array<{ key: string; startLine: number; lineCount: number; barLine: number }>): void {
    void document;
    const wanted = new Map(bars.map((bar) => [bar.key, bar]));
    for (const [key, thread] of [...this.bars]) {
      if (this.barUris.get(key) !== uri) continue;
      const bar = wanted.get(key);
      if (bar) {
        this.delegate.update(thread, bar);
        wanted.delete(key);
      } else {
        this.bars.delete(key);
        this.barUris.delete(key);
        this.delegate.dispose(thread);
      }
    }
    for (const bar of wanted.values()) {
      const parsedUri = vscode.Uri.parse(uri);
      this.bars.set(bar.key, this.delegate.create(parsedUri, bar));
      this.barUris.set(bar.key, uri);
    }
  }

  keys(): string[] {
    return [...this.bars.keys()];
  }

  clear(keyOrUri: string): void {
    const thread = this.bars.get(keyOrUri);
    if (thread) {
      this.bars.delete(keyOrUri);
      this.barUris.delete(keyOrUri);
      this.delegate.dispose(thread);
      return;
    }
    for (const [key, ownerUri] of [...this.barUris]) {
      if (ownerUri !== keyOrUri) continue;
      const owned = this.bars.get(key);
      this.bars.delete(key);
      this.barUris.delete(key);
      if (owned) this.delegate.dispose(owned);
    }
  }

  clearAll(): void {
    for (const [, thread] of this.bars) this.delegate.dispose(thread);
    this.bars.clear();
    this.barUris.clear();
  }
}

/** `wOe`：以 comment thread 呈现 hunk bars（可从 Diff 编辑器标题栏/评论栏操作） */
export function registerHunkCommentController(subscriptions: vscode.Disposable[], diff: DiffEngine): void {
  let controller: vscode.CommentController | undefined;
  const getController = () =>
    (controller ??= vscode.comments.createCommentController(HUNK_COMMENT_CONTROLLER_ID, "Claude Code proposed changes"));

  const registry = new GutterBarRegistry({
    create(uri, bar) {
      const thread = getController().createCommentThread(uri, new vscode.Range(bar.barLine, 0, bar.barLine, 0), []);
      thread.canReply = false;
      thread.label = THREAD_LABEL;
      thread.contextValue = hunkContextKey(bar);
      thread.state = vscode.CommentThreadState.Resolved;
      thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
      return thread;
    },
    update(thread, bar) {
      thread.range = new vscode.Range(bar.barLine, 0, bar.barLine, 0);
      thread.contextValue = hunkContextKey(bar);
    },
    dispose(thread) {
      if (isLiveThread(thread)) thread.dispose();
    },
    isLive: isLiveThread,
  });

  // 折叠（用户关闭）的 thread 视为已销毁，避免复活
  function isLiveThread(thread: vscode.CommentThread): boolean {
    return thread.collapsibleState !== vscode.CommentThreadCollapsibleState.Collapsed;
  }

  function syncAll(): void {
    const seen = new Set<string>();
    for (const document of vscode.workspace.textDocuments) {
      if (document.uri.scheme !== SCHEME.FS_RIGHT) continue;
      const uri = document.uri.toString();
      seen.add(uri);
      const editor = editorsForUri(uri)[0];
      registry.sync(uri, document, editor ? barsForEditor(editor, diff) : []);
    }
    for (const key of registry.keys()) {
      if (!seen.has(key)) registry.clear(key);
    }
  }

  subscriptions.push(
    onHunksChanged(syncAll),
    vscode.workspace.onDidCloseTextDocument((document) => {
      registry.clear(document.uri.toString());
    }),
    new vscode.Disposable(() => registry.clearAll()),
  );
}

// ---------------------------------------------------------------------------
// Edit 工具语义（原始 xOe/u9t/COe/AOe/j9/d9t/f9t/p9t）
// ---------------------------------------------------------------------------

/** `xOe`：多段 old/new 替换（含"old 是前一个 new 的子串"防呆与全部错误文案） */
export function applyMultiEdits(original: string, edits: Array<{ oldString: string; newString: string; replaceAll?: boolean }>): string {
  let current = original;
  const appliedNewStrings: string[] = [];
  if (!original && edits.length === 1 && edits[0] && edits[0].oldString === "" && edits[0].newString === "") return "";
  for (const edit of edits) {
    const oldTrimmed = edit.oldString.replace(/\n+$/, "");
    for (const previousNew of appliedNewStrings) {
      if (oldTrimmed !== "" && previousNew.includes(oldTrimmed)) {
        throw Error("Cannot edit file: old_string is a substring of a new_string from a previous edit.");
      }
    }
    const before = current;
    if (edit.oldString === "") {
      current = edit.newString;
    } else {
      current = replaceOnce(current, edit.oldString, edit.newString, edit.replaceAll);
    }
    if (current === before) throw Error("String not found in file. Failed to apply edit.");
    appliedNewStrings.push(edit.newString);
  }
  if (current === original) throw Error("Original and edited file match exactly. Failed to apply edit.");
  return current;
}

/** `u9t`：单次替换（replaceAll 时全量；new 为空且 old 不带尾换行但文中带 → 连换行一起删） */
function replaceOnce(text: string, oldString: string, newString: string, replaceAll = false): string {
  const replace = replaceAll
    ? (source: string, search: string, replacement: string) => source.replaceAll(search, () => replacement)
    : (source: string, search: string, replacement: string) => source.replace(search, () => replacement);
  if (newString !== "") return replace(text, oldString, newString);
  return !oldString.endsWith("\n") && text.includes(oldString + "\n")
    ? replace(text, oldString + "\n", newString)
    : replace(text, oldString, newString);
}

/** `COe`：CRLF → LF */
function normalizeCrlf(text: string): string {
  return text.replaceAll("\r\n", "\n");
}

/** `AOe`：是否包含真实替换（非纯新建） */
export function hasRealEdits(edits: Array<{ oldString: string }>): boolean {
  return edits.some((edit) => edit.oldString !== "");
}

const DIFF_CONTEXT_LINES = 3;

/** `f9t`：structuredPatch 计算（singleHunk 用超大 context 聚合成一块） */
function computeHunks(options: {
  filePath: string;
  oldContent: string;
  newContent: string;
  ignoreWhitespace?: boolean;
  singleHunk?: boolean;
}, diff: DiffEngine): DiffHunk[] {
  return (
    diff.structuredPatch(options.filePath, options.filePath, options.oldContent, options.newContent, undefined, undefined, {
      ignoreWhitespace: options.ignoreWhitespace ?? false,
      context: options.singleHunk ? 100000 : DIFF_CONTEXT_LINES,
    })?.hunks ?? []
  );
}

/** `d9t`：hunk → 逐 hunk 的 old/new 字符串对 */
function hunksToEdits(hunks: DiffHunk[]): Array<{ oldString: string; newString: string; replaceAll: boolean }> {
  return hunks.map((hunk) => {
    const oldLines: string[] = [];
    const newLines: string[] = [];
    for (const line of hunk.lines) {
      if (line.startsWith(" ")) {
        oldLines.push(line.slice(1));
        newLines.push(line.slice(1));
      } else if (line.startsWith("-")) oldLines.push(line.slice(1));
      else if (line.startsWith("+")) newLines.push(line.slice(1));
    }
    return { oldString: oldLines.join("\n"), newString: newLines.join("\n"), replaceAll: false };
  });
}

/** `j9`：新旧全文 → 逐 hunk 替换集（single 模式整段一对；可选 CRLF 归一） */
export function editsToHunkEdits(
  filePath: string,
  oldContent: string,
  newContent: string,
  mode: "single" | "hunks",
  diff: DiffEngine,
  options: { normalizeLineEndings: boolean },
): Array<{ oldString: string; newString: string; replaceAll: boolean }> {
  const normalizedOld = options.normalizeLineEndings ? normalizeCrlf(oldContent) : oldContent;
  const normalizedNew = options.normalizeLineEndings ? normalizeCrlf(newContent) : newContent;
  const single = mode === "single";
  const hunks = computeHunks({ filePath, oldContent: normalizedOld, newContent: normalizedNew, singleHunk: single }, diff);
  if (hunks.length === 0) return [];
  if (single) return [{ oldString: normalizedOld, newString: normalizedNew, replaceAll: false }];
  return hunksToEdits(hunks);
}
