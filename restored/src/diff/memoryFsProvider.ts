/**
 * memoryFsProvider —— 内存虚拟文件系统（原始符号: 141055-141158 区间）。
 *
 * 职责：为 proposed diff（左右两栏）与 readonly 预览提供不落盘的虚拟文档。
 *   - `cre`  → normalizeWinPath（win 路径 → /c:/ 形式，供 URI path 使用）
 *   - `ptt`  → InMemoryFile（FileType.File、mtime/size 动态计算）
 *   - `oy`   → InMemoryFileSystemProvider（workspace.registerFileSystemProvider）
 *   - `ure`  → ReadonlyContentProvider（registerTextDocumentContentProvider）
 *
 * scheme 常量见 src/constants.ts（SCHEME.FS_LEFT / FS_RIGHT / FS_READONLY）。
 */

import * as vscode from "vscode";

/** `cre`：Windows 路径规范化为 URI 可用形式（\\\\server → /server；C:\ → /c:/） */
export function normalizeWinPath(value: string): string {
  if (!value.includes("\\")) return value;
  if (value.startsWith("\\\\")) return "/" + value.substring(2).replace(/\\/g, "/");
  if (/^[a-zA-Z]:/.test(value)) {
    value = value.replace(/^([a-zA-Z]):/, (_match, drive: string) => "/" + drive.toLowerCase() + ":");
  }
  return value.replace(/\\/g, "/");
}

/** `ptt`：单条内存文件 */
class InMemoryFile implements vscode.FileStat {
  uri: vscode.Uri;
  contents: Uint8Array;
  type = vscode.FileType.File;
  ctime: number;
  modifiedTime: number;

  constructor(uri: vscode.Uri, contents: Uint8Array) {
    this.uri = uri;
    this.contents = contents;
    this.ctime = this.modifiedTime = Date.now();
  }

  get mtime(): number {
    return this.modifiedTime;
  }
  get size(): number {
    return this.data.length;
  }
  get data(): Uint8Array {
    return this.contents;
  }
  write(contents: Uint8Array): void {
    this.modifiedTime = Date.now();
    this.contents = contents;
  }
}

/** `oy`：内存 FileSystemProvider（createFile 供扩展侧写入，writeFile 走变更事件） */
export class InMemoryFileSystemProvider implements vscode.FileSystemProvider {
  scheme: string;
  documents = new Map<string, InMemoryFile>();
  private emitter = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  onDidChangeFile = this.emitter.event;

  constructor(scheme: string) {
    this.scheme = scheme;
  }

  /** `uriFor`：路径 → 本 scheme 的 URI（win 路径先规范化） */
  uriFor(path: string): vscode.Uri {
    let normalized = path;
    if (process.platform === "win32") normalized = normalizeWinPath(path);
    return vscode.Uri.from({ scheme: this.scheme, path: normalized });
  }

  /** `createFile`：已存在则覆写内容，否则新建 */
  createFile(path: string, contents: string): InMemoryFile {
    const uri = this.uriFor(path);
    const existing = this.documents.get(uri.path);
    if (existing) {
      this.writeFile(uri, new TextEncoder().encode(contents));
      return existing;
    }
    const file = new InMemoryFile(uri, new TextEncoder().encode(contents));
    this.documents.set(uri.path, file);
    return file;
  }

  watch(_uri: vscode.Uri): vscode.Disposable {
    // 内存文件不提供外部变更；订阅方经 onDidChangeFile 收扩展自身的写入
    return new vscode.Disposable(() => {});
  }

  stat(uri: vscode.Uri): vscode.FileStat {
    return this.find(uri);
  }

  private find(uri: vscode.Uri): InMemoryFile {
    let path = uri.path;
    if (process.platform === "win32") path = normalizeWinPath(uri.path);
    const file = this.documents.get(path);
    if (!file) throw vscode.FileSystemError.FileNotFound(uri);
    return file;
  }

  readDirectory(_uri: vscode.Uri): never {
    throw vscode.FileSystemError.FileNotFound(_uri);
  }

  readFile(uri: vscode.Uri): Uint8Array {
    const data = this.find(uri).data;
    if (data) return data;
    throw vscode.FileSystemError.FileNotFound(uri);
  }

  writeFile(uri: vscode.Uri, contents: Uint8Array): void {
    this.find(uri).write(contents);
    this.emitter.fire([{ type: vscode.FileChangeType.Changed, uri }]);
  }

  createDirectory(_uri: vscode.Uri): never {
    throw vscode.FileSystemError.Unavailable();
  }

  delete(_uri: vscode.Uri): never {
    throw vscode.FileSystemError.Unavailable();
  }

  rename(_oldUri: vscode.Uri, _newUri: vscode.Uri, _options: { overwrite: boolean }): never {
    throw vscode.FileSystemError.Unavailable();
  }
}

/** `ure`：只读内容 provider（readonly 预览；文档按 uri.toString() 记账） */
export class ReadonlyContentProvider implements vscode.TextDocumentContentProvider {
  scheme: string;
  documents = new Map<string, string>();
  private onDidChangeEmitter = new vscode.EventEmitter<vscode.Uri>();
  onDidChange = this.onDidChangeEmitter.event;

  constructor(scheme: string) {
    this.scheme = scheme;
  }

  createFile(path: string, contents: string): vscode.Uri {
    let normalized = path;
    if (process.platform === "win32") normalized = normalizeWinPath(path);
    const uri = vscode.Uri.from({ scheme: this.scheme, path: normalized });
    this.addDocument(uri, contents);
    return uri;
  }

  provideTextDocumentContent(uri: vscode.Uri): string {
    return this.documents.get(uri.toString()) || "";
  }

  addDocument(uri: vscode.Uri, contents: string): void {
    this.documents.set(uri.toString(), contents);
    this.onDidChangeEmitter.fire(uri);
  }
}

/** `sre`：仅接受非 remote 会话键（Od 是 stripRemotePrefix 的原始形式） */
export function localSessionKeyOrUndefined(key: string | undefined): string | undefined {
  return key !== undefined && !key.startsWith("remote:") ? key : undefined;
}

/** `N0`：HTML 转义（getHtmlForWebview 等使用） */
export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
