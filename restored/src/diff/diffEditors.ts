/**
 * diffEditors —— MCP openDiff 视图与 diff tab 管理（原始符号: 142298-142481 区间）。
 *
 * 业务逻辑（$tt openDiff MCP 工具）：
 *   1. 左侧文件：磁盘脏文档用内存 FS 快照，读不到则建空临时文件。
 *      右侧：新内容写入临时 FS 并打开（保证文档存在）。
 *   2. 先关闭同 URI 的旧 diff tab（Ltt），vscode.diff 打开后等新 tab 出现（Utt 轮询）。
 *   3. 结果三路竞速：
 *      - 保存事件（autoSave=off 时）→ FILE_SAVED + 保存内容（含 500ms 撤销保护）
 *      - 用户点 Accept/Reject（由调用方经 onDecision 注入）→ FILE_SAVED / DIFF_REJECTED
 *      - diff tab 被关闭 → DIFF_REJECTED
 *   4. "type" 命令拦截 1 秒：吞掉打开 diff 时的首个输入事件，防误改。
 *
 * 命名对照：
 *   Dtt→isSameDiffPair  bre→closeDiffTab  Ltt→closeMatchingDiffTabs
 *   Ntt→closeAllClaudeDiffTabs  Mtt→closeTabByLabel  $tt→openDiffAndWait
 *   PB→listTabs  Utt→pollUntil  gh→typeInterceptor  yd→focusActiveTerminal(../terminal)
 */

import * as fsSync from "fs";
import * as vscode from "vscode";
import type { InMemoryFileSystemProvider } from "./memoryFsProvider";

export interface DiffLogger {
  info(...parts: unknown[]): void;
  warn(...parts: unknown[]): void;
  error(...parts: unknown[]): void;
  appendLine?(...parts: unknown[]): void;
}

/** `Dtt`：diff tab 是否为给定左/右 URI 对 */
function isSameDiffPair(input: vscode.TabInputTextDiff, left: vscode.Uri, right: vscode.Uri): boolean {
  return input.original.toString() === left.toString() && input.modified.toString() === right.toString();
}

/** `bre`：保存 modified 侧再关闭 tab */
async function closeDiffTab(tab: vscode.Tab, logger: DiffLogger): Promise<void> {
  const input = tab.input;
  if (input instanceof vscode.TabInputTextDiff) {
    try {
      await (await vscode.workspace.openTextDocument(input.modified)).save();
    } catch (error) {
      logger.error("Error saving modified file:", error);
    }
  }
  await vscode.window.tabGroups.close(tab);
}

/** `Ltt`：关闭与给定左右 URI 相同的 diff tab，返回关闭数 */
export async function closeMatchingDiffTabs(logger: DiffLogger, left: vscode.Uri, right: vscode.Uri): Promise<number> {
  let closed = 0;
  for (const group of vscode.window.tabGroups.all) {
    for (const tab of group.tabs) {
      if (tab.input instanceof vscode.TabInputTextDiff && isSameDiffPair(tab.input, left, right)) {
        await closeDiffTab(tab, logger);
        closed++;
      }
    }
  }
  if (closed > 0) logger.info(`Closed ${closed} existing diff tab(s) with matching URIs`);
  return closed;
}

/** `Ntt`：关闭全部 "[Claude Code]" diff tab（closeAllDiffTabs 工具用） */
export async function closeAllClaudeDiffTabs(logger: DiffLogger): Promise<number> {
  let closed = 0;
  logger.info("Closing all diff tabs in the editor...");
  for (const group of vscode.window.tabGroups.all) {
    for (const tab of group.tabs) {
      if (tab.input instanceof vscode.TabInputTextDiff && tab.label.includes("[Claude Code]")) {
        await closeDiffTab(tab, logger);
        closed++;
      }
    }
  }
  logger.info(`Closed ${closed} diff tabs.`);
  return closed;
}

/** `Mtt`：按标题关闭单个 tab */
export async function closeTabByLabel(label: string, logger: DiffLogger): Promise<boolean> {
  for (const group of vscode.window.tabGroups.all) {
    for (const tab of group.tabs) {
      if (tab.label === label) {
        await closeDiffTab(tab, logger);
        return true;
      }
    }
  }
  return false;
}

/** `PB`：扁平列出全部 tab（label/isDiff/isActive/viewColumn） */
function listTabs(): Array<{ tab: vscode.Tab; label: string; isDiff: boolean; viewColumn: number; isActive: boolean }> {
  return vscode.window.tabGroups.all.flatMap((group) =>
    group.tabs.map((tab) => ({
      tab,
      label: tab.label,
      isDiff: tab.input instanceof vscode.TabInputTextDiff,
      viewColumn: group.viewColumn,
      isActive: tab.isActive,
    })),
  );
}

/** `Utt`：100ms 间隔轮询直到条件成立（可选超时报错） */
function pollUntil(condition: () => boolean, timeoutMs?: number): Promise<void> {
  return new Promise((resolve, reject) => {
    let timeout: NodeJS.Timeout | undefined;
    const interval = setInterval(() => {
      if (condition()) {
        clearInterval(interval);
        if (timeout) clearTimeout(timeout);
        resolve();
      }
    }, 100);
    if (timeoutMs) {
      timeout = setTimeout(() => {
        clearInterval(interval);
        reject(Error(`Timeout waiting after ${timeoutMs}ms`));
      }, timeoutMs);
    }
  });
}

/** openDiff MCP 工具结果 */
export interface OpenDiffResult {
  content: Array<{ type: "text" | "image"; text?: string; data?: string; mimeType?: string }>;
}

let typeInterceptor: vscode.Disposable | undefined;
let typeInterceptorTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * `$tt`：openDiff 主体。onDecision 由调用方（acceptDiff/rejectDiff UI 命令）注入，
 * 在用户于 diff 标题栏作出决定时 resolve。
 */
export async function openDiffAndWait(options: {
  logger: DiffLogger;
  leftTempFileProvider: InMemoryFileSystemProvider;
  rightTempFileProvider: InMemoryFileSystemProvider;
  originalPath: string;
  newPath: string;
  newContents: string;
  title: string;
  /** 订阅用户的 accept/reject 决定（原 a 参数：onDidChangeTabGroups 系事件回调） */
  onDecision: (callback: (event: { accepted: boolean }) => void) => vscode.Disposable;
  disposables: vscode.Disposable[];
}): Promise<OpenDiffResult> {
  const { logger, leftTempFileProvider, rightTempFileProvider, originalPath, newPath, newContents, title } = options;
  logger.info("diff from", originalPath, "to", newPath, "as", title);
  let leftUri = vscode.Uri.file(originalPath);
  try {
    if ((await vscode.workspace.openTextDocument(leftUri)).isDirty) {
      // 脏文档：用磁盘内容快照到内存 FS，避免 diff 打开时丢失
      const disk = fsSync.readFileSync(originalPath, "utf8");
      leftUri = leftTempFileProvider.createFile(originalPath, disk).uri;
    }
  } catch {
    logger.info("leftTempFileProvider.createFile", originalPath);
    leftUri = leftTempFileProvider.createFile(originalPath, "").uri;
  }
  const rightUri = rightTempFileProvider.createFile(newPath, newContents).uri;
  await vscode.workspace.openTextDocument(rightUri);
  const isOurDiffTab = (tab: vscode.Tab) => tab.input instanceof vscode.TabInputTextDiff && tab.input.modified.toString() === rightUri.toString();

  if ((await closeMatchingDiffTabs(logger, leftUri, rightUri)) > 0) {
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  // 跟踪右侧文档的编辑内容与"多段非撤销编辑"时间戳（500ms 内保存则用编辑前内容）
  let previousContents = newContents;
  let latestContents = newContents;
  let heavyEdit: { time: number; contents: string } | undefined;
  options.disposables.push(
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.uri.toString() === rightUri.toString()) {
        previousContents = latestContents;
        latestContents = event.document.getText();
        if (
          event.contentChanges.length > 3 &&
          event.reason !== vscode.TextDocumentChangeReason.Undo &&
          event.reason !== vscode.TextDocumentChangeReason.Redo
        ) {
          heavyEdit = { time: Date.now(), contents: previousContents };
        }
      }
    }),
  );

  const savedText = new Promise<string>((resolve) => {
    options.disposables.push(
      vscode.workspace.onWillSaveTextDocument((event) => {
        if (event.document.uri.toString() === rightUri.toString()) {
          let text = event.document.getText();
          if (heavyEdit && Date.now() - heavyEdit.time < 500) {
            text = heavyEdit.contents;
            const lastLine = event.document.lineCount > 0 ? event.document.lineCount - 1 : 0;
            const endPos = event.document.lineAt(lastLine).range.end;
            event.waitUntil(Promise.resolve([vscode.TextEdit.replace(new vscode.Range(0, 0, endPos.line, endPos.character), text)]));
          } else {
            event.waitUntil(Promise.resolve([] as vscode.TextEdit[]));
          }
          resolve(text);
        }
      }),
    );
  });

  // 打开 diff 后 1 秒内拦截 "type" 命令，吞掉首个按键（防止把焦点按键打进 diff 文档）
  let intercepting = true;
  if (typeInterceptorTimer !== undefined) {
    clearTimeout(typeInterceptorTimer);
    typeInterceptorTimer = undefined;
  }
  if (typeInterceptor) {
    typeInterceptor.dispose();
    typeInterceptor = undefined;
  }
  try {
    typeInterceptor = vscode.commands.registerCommand("type", (args) => {
      if (intercepting && vscode.window.activeTextEditor?.document.uri.toString() === rightUri.toString()) return;
      return vscode.commands.executeCommand("default:type", args);
    });
    typeInterceptorTimer = setTimeout(() => {
      typeInterceptorTimer = undefined;
      intercepting = false;
      if (typeInterceptor) {
        typeInterceptor.dispose();
        typeInterceptor = undefined;
      }
    }, 1000);
    options.disposables.push(
      typeInterceptor,
      new vscode.Disposable(() => {
        if (typeInterceptorTimer !== undefined) {
          clearTimeout(typeInterceptorTimer);
          typeInterceptorTimer = undefined;
        }
      }),
    );
  } catch (error) {
    logger.warn("Could not register type command interceptor:", error);
  }

  const tabsBefore = listTabs();
  await vscode.commands.executeCommand("vscode.diff", leftUri, rightUri, title, { preview: false });
  logger.info("diff result", undefined, title, leftUri, rightUri, { preview: false });
  try {
    await pollUntil(() => listTabs().some((entry) => isOurDiffTab(entry.tab)), 1000);
  } catch (error) {
    const newTabs = listTabs()
      .filter((entry) => !tabsBefore.some((before) => before.label === entry.label))
      .map((entry) => ({ label: entry.label, isDiff: entry.isDiff }));
    logger.error(`Failed to open diff tab, possibly new tabs: ${JSON.stringify(newTabs)}`);
    throw error;
  }

  // 三路竞速：用户决定 / tab 关闭 / 文件保存（autoSave=off 时保存也是接受信号）
  const decision = new Promise<{ accepted: boolean }>((resolve) => {
    options.disposables.push(
      options.onDecision((event) => {
        if (listTabs().some((entry) => entry.tab.isActive && isOurDiffTab(entry.tab))) resolve(event);
      }),
    );
  }).then((event) => {
    if (event.accepted) {
      logger.info("diff_accepted", title);
      return {
        content: [
          { type: "text" as const, text: "FILE_SAVED" },
          { type: "text" as const, text: latestContents },
        ],
      };
    }
    return {
      content: [
        { type: "text" as const, text: "DIFF_REJECTED" },
        { type: "text" as const, text: title },
      ],
    };
  });

  let tabPollCancelled = false;
  const tabClosed = pollUntil(() => tabPollCancelled || !listTabs().some((entry) => isOurDiffTab(entry.tab))).then(() => {
    logger.info("tab_closed", title);
    return {
      content: [
        { type: "text" as const, text: "DIFF_REJECTED" },
        { type: "text" as const, text: title },
      ],
    } as OpenDiffResult;
  });

  const saved = savedText.then((text) => {
    logger.info("file_saved", title);
    return {
      content: [
        { type: "text" as const, text: "FILE_SAVED" },
        { type: "text" as const, text },
      ],
    } as OpenDiffResult;
  });

  const races: Promise<OpenDiffResult>[] = [tabClosed, decision];
  if (vscode.workspace.getConfiguration("files").get<string>("autoSave") === "off") races.push(saved);
  try {
    return await Promise.race(races);
  } finally {
    tabPollCancelled = true;
  }
}
