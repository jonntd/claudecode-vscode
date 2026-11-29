/**
 * tools —— IDE MCP 工具实现（原始符号: eB/UJe/FJe/$Je/BJe/HJe/jJe @135482-135707
 *          + 选区上下文帮手 GD/Ux/KD/CAe @53233-53290）。
 *
 * 工具一览（与 mcpServer.ts 的注册清单对应）：
 *   eB  → getDiagnostics      UJe → openFile           FJe → getOpenEditors
 *   $Je → getCurrentSelection  BJe → getWorkspaceFolders HJe → checkDocumentDirty
 *   jJe → saveDocument
 *
 * 选区上下文（被选区跟踪/mn/getCurrentSelection 共用）：
 *   KD → extractSelection（文档+选区 → filePath/sourceUri/行号/文本）
 *   GD → selectionAllowed（attachOpenFile || (attachSelection && 有文本)）
 *   Ux → redactSelection（未开 attachSelection 时清空文本；文件未开时清空路径）
 *   xAe→ visibleEditorCountBehavior（0 → "clear"，否则 "retain"）
 */

import * as path from "path";
import * as vscode from "vscode";
import { collectDiagnostics } from "./diagnostics";
import { getAttachSettings } from "../state/extensionState";

/** MCP 工具统一返回形状 */
export type ToolResult = { content: Array<{ type: string; text: string }> };

// ---------------------------------------------------------------------------
// getDiagnostics（原始 eB）
// ---------------------------------------------------------------------------

export async function getDiagnostics(args: { uri?: string } = {}): Promise<ToolResult> {
  try {
    const snapshots = collectDiagnostics(args.uri);
    return { content: [{ type: "text", text: JSON.stringify(snapshots, null, 2) }] };
  } catch (error) {
    console.error("Error getting diagnostics through MCP:", error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// openFile（原始 UJe）
// ---------------------------------------------------------------------------

export async function openFile(args: {
  filePath: string;
  preview?: boolean;
  startText?: string;
  endText?: string;
  selectToEndOfLine?: boolean;
  makeFrontmost?: boolean;
}): Promise<ToolResult> {
  try {
    if (!args.filePath) throw Error("File path is required");
    // 相对路径 → 第一个工作区根解析
    let uri: vscode.Uri;
    if (!path.isAbsolute(args.filePath) && vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
      const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
      const absolute = path.join(root, args.filePath);
      uri = vscode.Uri.file(absolute);
      console.log(`Converted relative path '${args.filePath}' to absolute: '${absolute}'`);
    } else {
      uri = vscode.Uri.file(args.filePath);
    }
    try {
      await vscode.workspace.fs.stat(uri);
      const document = await vscode.workspace.openTextDocument(uri);
      const alreadyVisible = vscode.window.visibleTextEditors.some((editor) => editor.document.uri.toString() === uri.toString());
      let editor: vscode.TextEditor | undefined;
      if (args.makeFrontmost !== false || !alreadyVisible) {
        editor = await vscode.window.showTextDocument(document, { preview: args.preview, preserveFocus: args.makeFrontmost === false });
      } else {
        editor = vscode.window.visibleTextEditors.find((candidate) => candidate.document.uri.toString() === uri.toString());
      }
      if (args.startText && editor) {
        const text = document.getText();
        let result = { success: true, filePath: uri.fsPath, message: `Opened file: ${uri.fsPath}` };
        const startIndex = text.indexOf(args.startText);
        if (startIndex !== -1) {
          const startPosition = document.positionAt(startIndex);
          let endPosition: vscode.Position;
          if (args.endText) {
            const endIndex = text.substring(startIndex + args.startText.length).indexOf(args.endText);
            if (endIndex !== -1) {
              const endOffset = startIndex + args.startText.length + endIndex + args.endText.length;
              endPosition = document.positionAt(endOffset);
              if (args.selectToEndOfLine) endPosition = new vscode.Position(endPosition.line, Number.MAX_SAFE_INTEGER);
              editor.selection = new vscode.Selection(startPosition, endPosition);
              editor.revealRange(new vscode.Range(startPosition, endPosition), vscode.TextEditorRevealType.InCenter);
              result.message = `Opened file and selected text from "${args.startText}" to "${args.endText}"`;
            } else {
              editor.selection = new vscode.Selection(startPosition, startPosition);
              editor.revealRange(new vscode.Range(startPosition, startPosition), vscode.TextEditorRevealType.InCenter);
              result.message = `Opened file and positioned at "${args.startText}" (end text "${args.endText}" not found)`;
            }
          } else {
            endPosition = document.positionAt(startIndex + args.startText.length);
            editor.selection = new vscode.Selection(startPosition, endPosition);
            editor.revealRange(new vscode.Range(startPosition, endPosition), vscode.TextEditorRevealType.InCenter);
            result.message = `Opened file and selected text "${args.startText}"`;
          }
        } else {
          result.message = `Opened file, but text "${args.startText}" not found`;
        }
        return { content: [{ type: "text", text: result.message }] };
      }
      const info: Record<string, unknown> = { success: true, filePath: uri.fsPath, fileUrl: document.uri.toString(), message: `Opened file: ${uri.fsPath}` };
      if (args.makeFrontmost === false) {
        info.languageId = document.languageId;
        info.lineCount = document.lineCount;
        info.isDirty = document.isDirty;
        info.isUntitled = document.isUntitled;
        info.isClosed = document.isClosed;
      }
      return { content: [{ type: "text", text: args.makeFrontmost === false ? JSON.stringify(info, null, 2) : (info.message as string) }] };
    } catch {
      throw Error(`File not found: ${uri.fsPath}`);
    }
  } catch (error) {
    console.error("Error opening file through MCP:", error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// getOpenEditors（原始 FJe）
// ---------------------------------------------------------------------------

export async function getOpenEditors(): Promise<ToolResult> {
  try {
    const activeEditor = vscode.window.activeTextEditor;
    const tabs: Record<string, unknown>[] = [];
    for (const group of vscode.window.tabGroups.all) {
      for (const tab of group.tabs) {
        if (tab.input instanceof vscode.TabInputText) {
          const uri = tab.input.uri;
          const document = vscode.workspace.textDocuments.find((candidate) => candidate.uri.toString() === uri.toString());
          const entry: Record<string, unknown> = {
            uri: uri.toString(),
            isActive: tab.isActive,
            isPinned: tab.isPinned,
            isPreview: tab.isPreview,
            isDirty: tab.isDirty,
            label: tab.label,
            groupIndex: group.viewColumn ? group.viewColumn - 1 : 0,
            viewColumn: group.viewColumn,
            isGroupActive: group.isActive,
          };
          if (document) {
            entry.fileName = document.fileName;
            entry.languageId = document.languageId;
            entry.lineCount = document.lineCount;
            entry.isUntitled = document.isUntitled;
            if (activeEditor && activeEditor.document.uri.toString() === uri.toString() && getAttachSettings().attachSelection) {
              entry.selection = {
                start: { line: activeEditor.selection.start.line, character: activeEditor.selection.start.character },
                end: { line: activeEditor.selection.end.line, character: activeEditor.selection.end.character },
                isReversed: activeEditor.selection.isReversed,
              };
            }
          }
          tabs.push(entry);
        }
      }
    }
    return { content: [{ type: "text", text: JSON.stringify({ tabs }, null, 2) }] };
  } catch (error) {
    console.error("Error getting open editors through MCP:", error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// 选区上下文帮手（原始 KD/GD/Ux）
// ---------------------------------------------------------------------------

export interface SelectionContext {
  filePath: string;
  sourceUri: string;
  selectedText?: string;
  startColumn?: number;
  endColumn?: number;
  startLine: number;
  endLine: number;
  selection: { start: { line: number; character: number }; end: { line: number; character: number }; isEmpty: boolean };
}

/** `KD`：编辑器 → 选区上下文（空选区也带行号；非空时带文本与列号） */
export function extractSelection(editor: { document: vscode.TextDocument; selection: vscode.Selection }): SelectionContext {
  const document = editor.document;
  const filePath = document.fileName;
  const sourceUri = document.uri.toString();
  const selection = editor.selection;
  if (selection.isEmpty) {
    return {
      filePath,
      sourceUri,
      startLine: selection.start.line + 1,
      endLine: selection.start.line + 1,
      selection: { start: { line: selection.start.line, character: selection.start.character }, end: { line: selection.end.line, character: selection.end.character }, isEmpty: true },
    };
  }
  const selectedText = document.getText(selection);
  return {
    filePath,
    sourceUri,
    selectedText,
    startColumn: selection.start.character,
    endColumn: selection.end.character,
    startLine: selection.start.line + 1,
    endLine: selection.end.line + 1,
    selection: { start: { line: selection.start.line, character: selection.start.character }, end: { line: selection.end.line, character: selection.end.character }, isEmpty: false },
  };
}

/** `GD`：按 attach 设置判断选区是否可附加 */
export function selectionAllowed(text: string | undefined, settings: { attachOpenFile: boolean; attachSelection: boolean }): boolean {
  return settings.attachOpenFile || (settings.attachSelection && !!text);
}

/** `Ux`：按 attach 设置脱敏选区上下文 */
export function redactSelection(
  context: SelectionContext,
  settings: { attachOpenFile: boolean; attachSelection: boolean },
): SelectionContext {
  const redacted =
    settings.attachSelection || context.selection.isEmpty
      ? context
      : { ...context, selectedText: "", selection: { start: context.selection.start, end: context.selection.start, isEmpty: true } };
  return !selectionAllowed(redacted.selectedText ?? "", settings) || !redacted.filePath ? { ...redacted, filePath: "", sourceUri: "" } : redacted;
}

/** `xAe`：可见编辑器数 → 保留策略 */
export function visibleEditorCountBehavior(count: number): "clear" | "retain" {
  return count === 0 ? "clear" : "retain";
}

// ---------------------------------------------------------------------------
// getCurrentSelection（原始 $Je）
// ---------------------------------------------------------------------------

export async function getCurrentSelection(): Promise<ToolResult> {
  try {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return { content: [{ type: "text", text: JSON.stringify({ success: false, message: "No active editor found" }, null, 2) }] };
    }
    const context = extractSelection(editor);
    const settings = getAttachSettings();
    if (!selectionAllowed(context.selectedText, settings)) {
      return { content: [{ type: "text", text: JSON.stringify({ success: false, message: "No selection available" }, null, 2) }] };
    }
    return { content: [{ type: "text", text: JSON.stringify({ success: true, ...redactSelection(context, settings) }, null, 2) }] };
  } catch (error) {
    console.error("Error getting current selection through MCP:", error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// getWorkspaceFolders（原始 BJe）
// ---------------------------------------------------------------------------

export async function getWorkspaceFolders(): Promise<ToolResult> {
  try {
    const folders = (vscode.workspace.workspaceFolders || []).map((folder) => ({
      name: folder.name,
      uri: folder.uri.toString(),
      path: folder.uri.fsPath,
      index: folder.index,
    }));
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              success: true,
              folders,
              rootPath: vscode.workspace.rootPath || null,
              workspaceFile: vscode.workspace.workspaceFile?.toString() || null,
            },
            null,
          ),
        },
      ],
    };
  } catch (error) {
    console.error("Error getting workspace folders through MCP:", error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// 路径解析帮手（checkDocumentDirty / saveDocument 共用）
// ---------------------------------------------------------------------------

function resolveFileUri(filePath: string): vscode.Uri {
  if (!filePath) throw Error("File path is required");
  if (!path.isAbsolute(filePath) && vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
    const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
    const absolute = path.join(root, filePath);
    console.log(`Converted relative path '${filePath}' to absolute: '${absolute}'`);
    return vscode.Uri.file(absolute);
  }
  return vscode.Uri.file(filePath);
}

// ---------------------------------------------------------------------------
// checkDocumentDirty（原始 HJe）/ saveDocument（原始 jJe）
// ---------------------------------------------------------------------------

export async function checkDocumentDirty(args: { filePath?: string }): Promise<ToolResult> {
  try {
    const uri = resolveFileUri(args.filePath!);
    const document = vscode.workspace.textDocuments.find((candidate) => candidate.uri.toString() === uri.toString());
    if (!document) {
      return { content: [{ type: "text", text: JSON.stringify({ success: false, message: `Document not open: ${uri.fsPath}` }, null, 2) }] };
    }
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ success: true, filePath: uri.fsPath, isDirty: document.isDirty, isUntitled: document.isUntitled }, null, 2),
        },
      ],
    };
  } catch (error) {
    console.error("Error checking document dirty state through MCP:", error);
    throw error;
  }
}

export async function saveDocument(args: { filePath?: string }): Promise<ToolResult> {
  try {
    const uri = resolveFileUri(args.filePath!);
    const document = vscode.workspace.textDocuments.find((candidate) => candidate.uri.toString() === uri.toString());
    if (!document) {
      return { content: [{ type: "text", text: JSON.stringify({ success: false, message: `Document not open: ${uri.fsPath}` }, null, 2) }] };
    }
    const saved = await document.save();
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            { success: true, filePath: uri.fsPath, saved, message: saved ? "Document saved successfully" : "Document was not dirty or save failed" },
            null,
            2,
          ),
        },
      ],
    };
  } catch (error) {
    console.error("Error saving document through MCP:", error);
    throw error;
  }
}
