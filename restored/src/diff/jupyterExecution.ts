/**
 * jupyterExecution —— Jupyter notebook 执行 MCP 工具（原始符号: 142482-142563 区间）。
 *
 * 流程（Htt executeCode）：激活 ms-toolsai.jupyter → 取活动 notebook 的 kernel（必须 python）→
 * 插入带随机 metadata.id 的新 cell（G_r）→ QuickPick 确认（z_r）→ notebook.cell.execute →
 * 收集输出：error mime（W_r）→ 错误文本；image/png（K_r）→ base64 image；其余 → 文本。
 *
 * 命名对照：
 *   j_r→activateJupyterExtension  Gv→errorResult  Htt→executeNotebookCode
 *   z_r→confirmExecution  G_r→insertCodeCell  W_r→ERROR_MIME  K_r→PNG_MIME
 *   Uc→truncateForLog(本地)  cX→errorName(本地)  oa→errorMessage(本地)
 */

import * as crypto from "crypto";
import * as vscode from "vscode";

let jupyterActivation: Promise<unknown> | undefined;

/** `j_r`：Jupyter 扩展单次激活 */
async function activateJupyterExtension(): Promise<unknown> {
  if (!jupyterActivation) {
    const extension = vscode.extensions.getExtension("ms-toolsai.jupyter");
    if (!extension) throw Error("Jupyter extension not installed");
    jupyterActivation = Promise.resolve(extension.activate());
  }
  return jupyterActivation;
}

function errorText(value: unknown): string {
  return value instanceof Error ? value.message : String(value);
}

/** `Uc`：日志里的代码截断（原为单行截断；保留原语义：换行折叠 + 200 字符） */
function truncateForLog(code: string): string {
  const collapsed = code.replace(/\s+/g, " ").trim();
  return collapsed.length > 200 ? collapsed.slice(0, 200) + "…" : collapsed;
}

/** `cX`：错误名提取 */
function errorName(error: { name?: string }): string {
  return error?.name ?? "Error";
}

/** `Gv`：统一错误结果包 */
function errorResult(logger: { error(...parts: unknown[]): void }, message: string): { content: Array<{ type: "text"; text: string }> } {
  logger.error(message);
  return { content: [{ type: "text", text: message }] };
}

/** `z_r`：执行前 QuickPick 确认 */
async function confirmExecution(): Promise<boolean> {
  const picked = await vscode.window.showQuickPick(
    [
      { label: "Execute", description: "Run the code in the notebook" },
      { label: "Cancel", description: "Do not execute the code" },
    ],
    { title: "Claude Code Execution", placeHolder: "Choose whether to execute the code" },
  );
  return picked?.label === "Execute";
}

/** `G_r`：插入带 metadata.id 的新 python cell，返回 id */
async function insertCodeCell(code: string, notebook: vscode.NotebookDocument): Promise<string> {
  const cell = new vscode.NotebookCellData(vscode.NotebookCellKind.Code, code, "python");
  const id = crypto.randomUUID().slice(0, 8);
  cell.metadata = { id };
  const index = notebook.getCells().length;
  const edit = vscode.NotebookEdit.insertCells(index, [cell]);
  const workspaceEdit = new vscode.WorkspaceEdit();
  workspaceEdit.set(notebook.uri, [edit]);
  await vscode.workspace.applyEdit(workspaceEdit);
  return id;
}

const ERROR_MIME = vscode.NotebookCellOutputItem.error(Error("")).mime; // `W_r`
const PNG_MIME = "image/png"; // `K_r`

export interface ExecuteCodeLogger {
  info(...parts: unknown[]): void;
  error(...parts: unknown[]): void;
  appendLine?(...parts: unknown[]): void;
}

/** `Htt`：executeCode 工具主体 */
export async function executeNotebookCode(
  logger: ExecuteCodeLogger,
  code: string,
): Promise<{ content: Array<{ type: "text" | "image"; text?: string; data?: string; mimeType?: string }> }> {
  const notebookEditor = vscode.window.activeNotebookEditor;
  if (!notebookEditor) return errorResult(logger, "No active notebook editor found.");
  let api: { kernels: { getKernel(uri: vscode.Uri): Promise<{ language?: string } | undefined> } };
  try {
    api = (await activateJupyterExtension()) as typeof api;
  } catch {
    return errorResult(logger, "Unable to request Jupyter extension API. It is either not installed or not activated.");
  }
  const kernel = await api.kernels.getKernel(notebookEditor.notebook.uri);
  if (!kernel) return errorResult(logger, "No kernel found for the active notebook. Please connect to a kernel.");
  if (kernel.language !== "python") {
    return errorResult(logger, `Kernel language is ${kernel?.language}, not python.`);
  }
  const result: { content: Array<{ type: "text" | "image"; text?: string; data?: string; mimeType?: string }> } = { content: [] };
  try {
    logger.info(`Executing notebook code: ${truncateForLog(code)}`);
    const decoder = new TextDecoder();
    const cellId = await insertCodeCell(code, notebookEditor.notebook);
    const cell = notebookEditor.notebook.getCells().find((candidate) => candidate.metadata.id === cellId);
    if (!cell) return errorResult(logger, "No cell found in the notebook.");
    const cellIndex = notebookEditor.notebook.getCells().indexOf(cell);
    notebookEditor.revealRange(new vscode.NotebookRange(cellIndex, cellIndex + 1), vscode.NotebookEditorRevealType.InCenter);
    if (!(await confirmExecution())) {
      return errorResult(logger, "Code execution cancelled by user. Ask the user how they would like to proceed.");
    }
    await vscode.commands.executeCommand("notebook.cell.execute", {
      ranges: [{ start: cellIndex, end: cellIndex + 1 }],
      document: notebookEditor.notebook.uri,
    });
    for (const output of cell.outputs) {
      for (const item of output.items) {
        if (item.mime === ERROR_MIME) {
          const parsed = JSON.parse(decoder.decode(item.data)) as { name?: string; message?: string; stack?: string[] };
          logger.appendLine?.(
            `Error executing notebook code: ${errorName(parsed)} (message ${truncateForLog(parsed.message ?? "")}, traceback ${truncateForLog((parsed.stack ?? []).join("\n"))})`,
          );
          result.content.push({ type: "text", text: `Error: ${parsed.name}: ${parsed.message},/n ${parsed.stack}` });
        } else if (item.mime === PNG_MIME) {
          const base64 = Buffer.from(item.data).toString("base64");
          result.content.push({ type: "image", data: base64, mimeType: item.mime });
        } else {
          result.content.push({ type: "text", text: decoder.decode(item.data) });
        }
      }
    }
    logger.info("Code execution completed");
  } catch (error) {
    logger.error(`Code execution failed: ${errorText(error)}`);
  }
  return result;
}
