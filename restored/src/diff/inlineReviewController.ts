import * as fsSync from "fs";
import * as path from "path";
import * as vscode from "vscode";
import type { CheckpointReviewStore, ReviewHunk } from "./fileCheckpointReview";

/**
 * 编辑器内直接审阅控制器（类似 Augment / Antigravity Inline Review）：
 * - 打开 AI 修改过的文件时，用淡金色背景与左边框高亮改动区块；
 * - 在文件顶部与每个改动区块上方显示 CodeLens「✓ 保留 / ✕ 撤回」按钮；
 * - 任何保留/撤回操作均支持 Undo/Redo 恢复。
 */
export class InlineCheckpointReviewController implements vscode.CodeLensProvider, vscode.Disposable {
  private readonly store: CheckpointReviewStore;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly codeLensEmitter = new vscode.EventEmitter<void>();
  readonly onDidChangeCodeLenses = this.codeLensEmitter.event;

  private readonly addedLineDecoration = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: "rgba(73, 179, 109, 0.16)",
    borderWidth: "0 0 0 3px",
    borderStyle: "solid",
    borderColor: "rgba(73, 179, 109, 0.88)",
    overviewRulerColor: "rgba(73, 179, 109, 0.78)",
    overviewRulerLane: vscode.OverviewRulerLane?.Right ?? 4,
  });

  private readonly deletedAnchorDecoration = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    borderWidth: "2px 0 0 0",
    borderStyle: "solid",
    borderColor: "rgba(229, 83, 75, 0.82)",
    overviewRulerColor: "rgba(229, 83, 75, 0.75)",
    overviewRulerLane: vscode.OverviewRulerLane?.Right ?? 4,
  });

  constructor(store: CheckpointReviewStore) {
    this.store = store;
    this.disposables.push(
      this.addedLineDecoration,
      this.deletedAnchorDecoration,
      this.codeLensEmitter,
      ...(typeof vscode.languages?.registerCodeLensProvider === "function"
        ? [vscode.languages.registerCodeLensProvider({ scheme: "file" }, this)]
        : []),
      ...(typeof vscode.window?.onDidChangeActiveTextEditor === "function"
        ? [vscode.window.onDidChangeActiveTextEditor(() => this.refreshAllVisibleEditors())]
        : []),
      ...(typeof vscode.window?.onDidChangeVisibleTextEditors === "function"
        ? [vscode.window.onDidChangeVisibleTextEditors(() => this.refreshAllVisibleEditors())]
        : []),
      ...(typeof vscode.workspace?.onDidChangeTextDocument === "function"
        ? [
            vscode.workspace.onDidChangeTextDocument((e) => {
              if (e.document.uri.scheme === "file" && this.store.hasPendingReview(e.document.uri.fsPath)) {
                this.refreshEditorForUri(e.document.uri);
                this.codeLensEmitter.fire();
              }
            }),
          ]
        : []),
      vscode.commands.registerCommand("claude-vscode.review.acceptHunk", async (fsPath: string, hunkIndex: number) => {
        const text = await this.readCurrentText(fsPath);
        if (text === undefined) return;
        const res = this.store.acceptHunk(fsPath, text, hunkIndex);
        if (!res.success && res.error) void vscode.window?.showWarningMessage?.(res.error);
        this.refreshAll();
      }),
      vscode.commands.registerCommand("claude-vscode.review.rejectHunk", async (fsPath: string, hunkIndex: number) => {
        const text = await this.readCurrentText(fsPath);
        if (text === undefined) return;
        const res = await this.store.rejectHunk(fsPath, text, hunkIndex);
        if (!res.success && res.error) void vscode.window?.showWarningMessage?.(res.error);
        this.refreshAll();
      }),
      vscode.commands.registerCommand("claude-vscode.review.acceptFile", async (fsPath: string) => {
        const res = this.store.acceptFiles([fsPath], "保留本文件修改");
        if (!res.success && res.error) void vscode.window?.showWarningMessage?.(res.error);
        this.refreshAll();
      }),
      vscode.commands.registerCommand("claude-vscode.review.rejectFile", async (fsPath: string) => {
        const res = await this.store.revertFiles([fsPath], undefined, "撤回本文件修改");
        if (res.failedFiles.length > 0 && res.failedFiles[0]?.error) {
          void vscode.window?.showWarningMessage?.(res.failedFiles[0].error);
        }
        this.refreshAll();
      }),
      vscode.commands.registerCommand("claude-vscode.review.undo", async () => {
        const res = await this.store.undo();
        if (!res.success && res.error) void vscode.window?.showWarningMessage?.(res.error);
        this.refreshAll();
      }),
      vscode.commands.registerCommand("claude-vscode.review.redo", async () => {
        const res = await this.store.redo();
        if (!res.success && res.error) void vscode.window?.showWarningMessage?.(res.error);
        this.refreshAll();
      }),
    );

    const unsubStore = this.store.onDidChange(() => this.refreshAll());
    this.disposables.push({ dispose: unsubStore });
    this.refreshAllVisibleEditors();
  }

  /** 将快照同步到打开的编辑器缓冲区或磁盘 */
  static async syncFileToDiskAndEditor(filePath: string, existed: boolean, content: string): Promise<void> {
    const uri = vscode.Uri.file(filePath);
    const openDoc = vscode.workspace.textDocuments.find((d) => d.uri.fsPath === filePath);

    if (!existed) {
      if (fsSync.existsSync(filePath)) {
        fsSync.unlinkSync(filePath);
      }
      return;
    }

    if (openDoc) {
      const current = openDoc.getText();
      if (current !== content) {
        const fullRange = new vscode.Range(
          openDoc.positionAt(0),
          openDoc.positionAt(current.length),
        );
        const edit = new vscode.WorkspaceEdit();
        edit.replace(uri, fullRange, content);
        await vscode.workspace.applyEdit(edit);
        await openDoc.save();
      }
      return;
    }

    fsSync.mkdirSync(path.dirname(filePath), { recursive: true });
    fsSync.writeFileSync(filePath, content, "utf-8");
  }

  private async readCurrentText(fsPath: string): Promise<string | undefined> {
    const openDoc = vscode.workspace.textDocuments.find((d) => d.uri.fsPath === fsPath);
    if (openDoc) return openDoc.getText();
    if (fsSync.existsSync(fsPath)) return fsSync.readFileSync(fsPath, "utf-8");
    return undefined;
  }

  refreshAll(): void {
    this.refreshAllVisibleEditors();
    this.codeLensEmitter.fire();
  }

  private refreshAllVisibleEditors(): void {
    for (const editor of vscode.window?.visibleTextEditors ?? []) {
      this.paintEditor(editor);
    }
  }

  private refreshEditorForUri(uri: vscode.Uri): void {
    for (const editor of vscode.window?.visibleTextEditors ?? []) {
      if (editor.document.uri.toString() === uri.toString()) {
        this.paintEditor(editor);
      }
    }
  }

  private paintEditor(editor: vscode.TextEditor): void {
    if (editor.document.uri.scheme !== "file") return;
    const fsPath = editor.document.uri.fsPath;
    if (!this.store.hasPendingReview(fsPath)) {
      editor.setDecorations(this.addedLineDecoration, []);
      editor.setDecorations(this.deletedAnchorDecoration, []);
      return;
    }
    const hunks = this.store.computeFileHunks(fsPath, editor.document.getText());
    const addedDecs: vscode.DecorationOptions[] = [];
    const deletedDecs: vscode.DecorationOptions[] = [];
    const maxLine = Math.max(0, editor.document.lineCount - 1);

    for (const h of hunks) {
      let curNewLine = Math.max(0, h.newStart - 1);
      const pendingOld: string[] = [];
      const diffMd = new vscode.MarkdownString();
      diffMd.appendCodeblock(h.lines.join("\n"), "diff");

      for (const rawLine of h.lines) {
        const prefix = rawLine[0];
        const body = rawLine.slice(1);
        if (prefix === "-") {
          pendingOld.push(body);
        } else if (prefix === "+") {
          const lineIdx = Math.min(curNewLine, maxLine);
          const oldLine = pendingOld.shift();
          const oldPreview =
            oldLine !== undefined
              ? `  ← 原: ${oldLine.trim()}`
              : "  ← 新增";
          addedDecs.push({
            range: new vscode.Range(lineIdx, 0, lineIdx, 0),
            hoverMessage: diffMd,
            renderOptions: {
              after: {
                contentText: oldPreview.slice(0, 80),
                color: oldLine !== undefined ? "rgba(229, 83, 75, 0.85)" : "rgba(73, 179, 109, 0.80)",
                fontStyle: "italic",
              },
            },
          });
          curNewLine++;
        } else {
          // 如果前面只有删除行没有新增行，在当前上下文行顶部画红线提示删除
          if (pendingOld.length > 0) {
            const lineIdx = Math.min(curNewLine, maxLine);
            deletedDecs.push({
              range: new vscode.Range(lineIdx, 0, lineIdx, 0),
              hoverMessage: diffMd,
              renderOptions: {
                after: {
                  contentText: `  ← 上方已删除: ${pendingOld[0]!.trim()}${pendingOld.length > 1 ? ` (+${pendingOld.length - 1}行)` : ""}`.slice(0, 80),
                  color: "rgba(229, 83, 75, 0.85)",
                  fontStyle: "italic",
                },
              },
            });
            pendingOld.length = 0;
          }
          curNewLine++;
        }
      }

      if (pendingOld.length > 0) {
        const lineIdx = Math.min(curNewLine, maxLine);
        deletedDecs.push({
          range: new vscode.Range(lineIdx, 0, lineIdx, 0),
          hoverMessage: diffMd,
          renderOptions: {
            after: {
              contentText: `  ← 已删除: ${pendingOld[0]!.trim()}${pendingOld.length > 1 ? ` (+${pendingOld.length - 1}行)` : ""}`.slice(0, 80),
              color: "rgba(229, 83, 75, 0.85)",
              fontStyle: "italic",
            },
          },
        });
      }
    }

    editor.setDecorations(this.addedLineDecoration, addedDecs);
    editor.setDecorations(this.deletedAnchorDecoration, deletedDecs);
  }

  private firstChangedLineOfHunk(h: ReviewHunk, maxLine: number): number {
    let curNewLine = Math.max(0, h.newStart - 1);
    for (const rawLine of h.lines) {
      const prefix = rawLine[0];
      if (prefix === "+" || prefix === "-") {
        return Math.min(curNewLine, maxLine);
      }
      curNewLine++;
    }
    return Math.min(Math.max(0, h.newStart - 1), maxLine);
  }

  provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
    if (document.uri.scheme !== "file") return [];
    const fsPath = document.uri.fsPath;
    if (!this.store.hasPendingReview(fsPath)) return [];

    const hunks: ReviewHunk[] = this.store.computeFileHunks(fsPath, document.getText());
    if (hunks.length === 0) return [];

    const lenses: vscode.CodeLens[] = [];
    const topRange = new vscode.Range(0, 0, 0, 0);
    lenses.push(
      new vscode.CodeLens(topRange, {
        title: `✦ Claude 修改 (${hunks.length} 处)`,
        command: "",
      }),
      new vscode.CodeLens(topRange, {
        title: "✓ 保留本文件",
        command: "claude-vscode.review.acceptFile",
        arguments: [fsPath],
      }),
      new vscode.CodeLens(topRange, {
        title: "✕ 撤回本文件",
        command: "claude-vscode.review.rejectFile",
        arguments: [fsPath],
      }),
    );

    if (this.store.canUndo) {
      lenses.push(
        new vscode.CodeLens(topRange, {
          title: "↩ 撤销上次操作",
          command: "claude-vscode.review.undo",
        }),
      );
    }

    const maxLine = Math.max(0, document.lineCount - 1);
    for (const h of hunks) {
      const line = this.firstChangedLineOfHunk(h, maxLine);
      const range = new vscode.Range(line, 0, line, 0);
      lenses.push(
        new vscode.CodeLens(range, {
          title: "✓ 保留此块",
          command: "claude-vscode.review.acceptHunk",
          arguments: [fsPath, h.index],
        }),
        new vscode.CodeLens(range, {
          title: "✕ 撤回此块",
          command: "claude-vscode.review.rejectHunk",
          arguments: [fsPath, h.index],
        }),
      );
    }

    return lenses;
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
