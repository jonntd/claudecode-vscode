/**
 * selectionTracker.ts —— 编辑器选区/活动编辑器跟踪（宿主 → 面板 Selection 上下文）。
 *
 * 来源：bundle.pretty.js 143433-143491（模块级 iy/F0/$0/Gp 与 ryr/Are），以及其依赖
 *       vAe@53215/Rg@53225/CAe@53243/xAe@53249/AAe@53252/WD@53272/gu@56737/uL@56741。
 *
 * 原始压缩符号 → 新命名对照表：
 *   ryr  → trackEditorSelections（导出，extension.ts 调用）
 *   Are  → applyLatestSelection
 *   iy   → latestSelection（模块级状态，读取入口 getLatestSelection）
 *   F0   → latestSelectionSourceUri
 *   $0   → latestSelectionEditor
 *   Gp   → stalenessCounter（vAe 工厂创建：bump/isStale）
 *   vAe  → createStalenessCounter
 *   Rg   → isIgnoredScheme（nWt 集合 → IGNORED_SCHEMES）
 *   gu   → readAttachmentSettings（claudeCode.attachOpenFile/attachSelection，默认均 true）
 *   uL   → isAttachmentSettingChange
 *   xAe  → visibleEditorCountPolicy（0 个可见编辑器 → "clear"，否则 "retain"）
 *   AAe  → buildSelectionContext
 *   CAe  → filterSelectionContextForAttach
 *   WD   → pickFallbackEditor
 *   Lv   → deps.isUriIgnored（注入；memoized gitignore 判定，带可清空 .cache）
 *   Bt   → deps.getSetting（注入）
 *
 * 注意：原 bundle 中 MCP 的 getLatestSelection 工具（Ere@142584）读取的是另一份
 * 当前选区状态（Ka，由 ztt 维护），不在本文件范围。
 */

import * as vscode from "vscode";
import { DocumentClosedEvent } from "../types";
import { SCHEME } from "../constants";

/** claudeCode.* 设置读取函数（原始符号: Bt@56734） */
export type GetSetting = <T = unknown>(key: string) => T | undefined;

/**
 * 单条选区上下文（原始 AAe/CAe 产出物；字段名与原 bundle 一致）。
 * startLine/endLine 为 1 起始行号；仅在未忽略且非空选区时带列号与 selectedText。
 */
export interface SelectionContext {
  filePath: string;
  sourceUri: string;
  startLine: number;
  endLine: number;
  startColumn?: number;
  endColumn?: number;
  selectedText?: string;
}

/** attachOpenFile/attachSelection 设置对（原始 gu@56737 返回值） */
export interface AttachmentSettings {
  attachOpenFile: boolean;
  attachSelection: boolean;
}

/**
 * gitignore 忽略判定（原始符号: Lv@132144 —— memoized 的 Yfr，异步返回该 URI 是否被忽略）。
 * 原实现带 .cache（Map），extension 激活时在相关配置/工作区变化时 clear。
 */
export type IsUriIgnored = ((uri: vscode.Uri) => Promise<boolean>) & { cache?: { clear?(): void } };

/** trackEditorSelections 的注入依赖 */
export interface SelectionTrackerDeps {
  /** 原始符号: Lv */
  isUriIgnored: IsUriIgnored;
  /** 原始符号: Bt */
  getSetting: GetSetting;
}

/** trackEditorSelections 的返回值（原始 ryr 返回 { selectionChanged, documentClosed }） */
export interface SelectionTrackerEvents {
  /** 选区/活动编辑器变化事件（载荷为最新 SelectionContext 或 undefined 表示清空） */
  selectionChanged: vscode.Event<SelectionContext | undefined>;
  /** 非 Claude 虚拟文档关闭事件（原始 documentClosed emitter，载荷见 DocumentClosedEvent） */
  documentClosed: vscode.Event<DocumentClosedEvent>;
}

/**
 * 选区跟踪会跳过的 URI scheme（原始符号: nWt@53222）：
 * 内建 comment/output 面板 + proposed diff 双栏/只读虚拟文档（新legacy两套 scheme）。
 */
const IGNORED_SCHEMES = new Set<string>([
  "comment",
  "output",
  SCHEME.FS_LEFT,
  SCHEME.FS_RIGHT,
  SCHEME.FS_READONLY,
  SCHEME.CLAUDE_FS_LEFT,
  SCHEME.CLAUDE_FS_RIGHT,
]);

/** 是否为不参与选区跟踪的 scheme（原始符号: Rg@53225） */
function isIgnoredScheme(scheme: string): boolean {
  return IGNORED_SCHEMES.has(scheme);
}

/**
 * 过期令牌计数器（原始符号: vAe@53215，实例 Gp@143433）。
 * 异步判定（await gitignore）前后各 bump 一次，序号不等则丢弃过期结果。
 */
function createStalenessCounter(): { bump: () => number; isStale: (token: number) => boolean } {
  let counter = 0;
  return { bump: () => ++counter, isStale: (token) => token !== counter };
}

/** 读取 attachOpenFile/attachSelection 设置（缺省均为 true）（原始符号: gu@56737） */
function readAttachmentSettings(getSetting: GetSetting): AttachmentSettings {
  return {
    attachOpenFile: getSetting<boolean>("attachOpenFile") ?? true,
    attachSelection: getSetting("attachSelection") ?? true,
  };
}

/** 判定配置变化是否涉及 attach 设置（原始符号: uL@56741） */
function isAttachmentSettingChange(event: vscode.ConfigurationChangeEvent): boolean {
  return event.affectsConfiguration("claudeCode.attachOpenFile") || event.affectsConfiguration("claudeCode.attachSelection");
}

/** 可见编辑器数策略：0 → "clear"，否则 "retain"（原始符号: xAe@53249） */
function visibleEditorCountPolicy(visibleCount: number): "clear" | "retain" {
  return visibleCount === 0 ? "clear" : "retain";
}

/**
 * attach 设置过滤：attach 全关或没带文本时丢弃 filePath/fileUrl（原始符号: GD@53238，
 * 在 filterSelectionContextForAttach 内联使用）。
 */
function shouldAttach(selectedText: string | undefined, settings: AttachmentSettings): boolean {
  return settings.attachOpenFile || (settings.attachSelection && Boolean(selectedText));
}

/**
 * 把编辑器选区转成 SelectionContext（原始符号: AAe@53252）。
 * 空选区退化为单点行区间（start=end=行号+1）；仅在 gitignore 未忽略时读取选中文本。
 */
function buildSelectionContext(editor: vscode.TextEditor, isIgnored: boolean): SelectionContext {
  const document = editor.document;
  const filePath = document.fileName;
  const sourceUri = document.uri.toString();
  const selection = editor.selection;
  if (selection.isEmpty) {
    return { filePath, sourceUri, startLine: selection.start.line + 1, endLine: selection.start.line + 1 };
  }
  let selectedText: string | undefined;
  if (!isIgnored) selectedText = document.getText(selection);
  return {
    filePath,
    sourceUri,
    startLine: selection.start.line + 1,
    endLine: selection.end.line + 1,
    startColumn: selection.start.character,
    endColumn: selection.end.character,
    selectedText,
  };
}

/**
 * 按当前 attach 设置裁剪 SelectionContext（原始符号: CAe@53243）：
 * 不满足 attach 条件 → undefined；attachSelection 关闭（但有列号）时保留文件与行区间、
 * 丢弃列号与选中文本。
 */
function filterSelectionContextForAttach(
  context: SelectionContext,
  settings: AttachmentSettings,
): SelectionContext | undefined {
  if (!shouldAttach(context.selectedText, settings)) return undefined;
  return settings.attachSelection || context.startColumn === undefined
    ? context
    : { filePath: context.filePath, sourceUri: context.sourceUri, startLine: context.startLine, endLine: context.endLine };
}

/**
 * 活动编辑器不可用时的兜底选择：上一个选区编辑器 → 同 URI 可见编辑器 → 任意可见编辑器
 * （原始符号: WD@53272；参数为 window 对象以便测试注入）。
 */
function pickFallbackEditor(
  window: { activeTextEditor: vscode.TextEditor | undefined; visibleTextEditors: readonly vscode.TextEditor[] },
  previousEditor: vscode.TextEditor | undefined,
): vscode.TextEditor | undefined {
  const active = window.activeTextEditor;
  if (active && !isIgnoredScheme(active.document.uri.scheme)) return active;
  const previousUri = previousEditor?.document.uri.toString();
  return window.visibleTextEditors.find((editor) => editor === previousEditor) ??
    window.visibleTextEditors.find((editor) => editor.document.uri.toString() === previousUri);
}

/** 模块级最新选区状态（原始符号: iy / F0 / $0，由 ryr 的监听器写入） */
let latestSelection: SelectionContext | undefined;
let latestSelectionSourceUri: string | undefined;
let latestSelectionEditor: vscode.TextEditor | undefined;

/**
 * 读取最新选区上下文（原始符号: iy 的读侧；eyr 以 `() => iy` 传给 PanelController）。
 * 注入点（接线 TODO）：PanelControllerArgs.getLatestSelection 直接绑本函数。
 */
export function getLatestSelection(): SelectionContext | undefined {
  return latestSelection;
}

/** 写入最新选区状态并向面板广播（原始符号: Are@143489；attachmentSettings 即原 gu() 调用结果） */
function applyLatestSelection(
  selectionChanged: vscode.EventEmitter<SelectionContext | undefined>,
  editor: vscode.TextEditor,
  isIgnored: boolean,
  attachmentSettings: AttachmentSettings,
): void {
  latestSelectionEditor = editor;
  latestSelection = filterSelectionContextForAttach(buildSelectionContext(editor, isIgnored), attachmentSettings);
  latestSelectionSourceUri = latestSelection ? editor.document.uri.toString() : undefined;
  selectionChanged.fire(latestSelection);
}

/**
 * 注册选区/文档关闭跟踪（原始符号: ryr@143433）。
 *
 * 监听器与原 bundle 一一对应：
 *  1. onDidChangeTextEditorSelection —— 仅活动编辑器、非忽略 scheme；异步查 gitignore，
 *     期间用 staleness counter 丢弃过期结果；无选区时 fire(undefined)。
 *  2. onDidChangeActiveTextEditor —— 失焦且无可见编辑器时清空（有可见编辑器则保留）。
 *  3. onDidChangeConfiguration —— attach 设置变化时清空并按兜底编辑器重算。
 *  4. onDidCloseTextDocument —— 非 Claude scheme 文档关闭时发 documentClosed；
 *     若关闭的是最新选区文档则同步清空选区状态。
 */
export function trackEditorSelections(
  subscriptions: { push(disposable: vscode.Disposable): unknown },
  deps: SelectionTrackerDeps,
): SelectionTrackerEvents {
  const selectionChanged = new vscode.EventEmitter<SelectionContext | undefined>();
  const documentClosed = new vscode.EventEmitter<DocumentClosedEvent>();
  const stalenessCounter = createStalenessCounter();
  subscriptions.push(documentClosed);
  subscriptions.push(
    vscode.window.onDidChangeTextEditorSelection(async (event) => {
      if (event.textEditor !== vscode.window.activeTextEditor) return;
      if (isIgnoredScheme(event.textEditor.document.uri.scheme)) return;
      const token = stalenessCounter.bump();
      const isIgnored = await deps.isUriIgnored(event.textEditor.document.uri);
      if (stalenessCounter.isStale(token) || event.textEditor.document.isClosed) return;
      if (event.selections.length === 0) {
        selectionChanged.fire(undefined);
        return;
      }
      applyLatestSelection(selectionChanged, event.textEditor, isIgnored, readAttachmentSettings(deps.getSetting));
    }),
  );
  subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(async (editor) => {
      if (!editor) {
        if (visibleEditorCountPolicy(vscode.window.visibleTextEditors.length) === "retain") return;
        stalenessCounter.bump();
        latestSelection = undefined;
        latestSelectionSourceUri = undefined;
        latestSelectionEditor = undefined;
        selectionChanged.fire(undefined);
        return;
      }
      if (isIgnoredScheme(editor.document.uri.scheme)) return;
      const token = stalenessCounter.bump();
      const isIgnored = await deps.isUriIgnored(editor.document.uri);
      if (stalenessCounter.isStale(token) || editor.document.isClosed) return;
      applyLatestSelection(selectionChanged, editor, isIgnored, readAttachmentSettings(deps.getSetting));
    }),
  );
  let lastAttachmentSettings = readAttachmentSettings(deps.getSetting);
  subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(async (event) => {
      if (!isAttachmentSettingChange(event)) return;
      const currentSettings = readAttachmentSettings(deps.getSetting);
      if (currentSettings.attachOpenFile === lastAttachmentSettings.attachOpenFile && currentSettings.attachSelection === lastAttachmentSettings.attachSelection) {
        return;
      }
      lastAttachmentSettings = currentSettings;
      stalenessCounter.bump();
      latestSelection = undefined;
      latestSelectionSourceUri = undefined;
      selectionChanged.fire(undefined);
      const fallbackEditor = pickFallbackEditor(vscode.window, latestSelectionEditor);
      if (!fallbackEditor) return;
      const token = stalenessCounter.bump();
      const isIgnored = await deps.isUriIgnored(fallbackEditor.document.uri);
      if (stalenessCounter.isStale(token) || fallbackEditor.document.isClosed) return;
      applyLatestSelection(selectionChanged, fallbackEditor, isIgnored, currentSettings);
    }),
  );
  subscriptions.push(
    vscode.workspace.onDidCloseTextDocument((document) => {
      if (!isIgnoredScheme(document.uri.scheme)) {
        documentClosed.fire({ filePath: document.fileName, uri: document.uri.toString() });
      }
      if (document === latestSelectionEditor?.document) latestSelectionEditor = undefined;
      if (document.uri.toString() !== latestSelectionSourceUri) return;
      stalenessCounter.bump();
      latestSelection = undefined;
      latestSelectionSourceUri = undefined;
      selectionChanged.fire(undefined);
    }),
  );
  return { selectionChanged: selectionChanged.event, documentClosed: documentClosed.event };
}
