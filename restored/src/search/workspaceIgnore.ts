/**
 * workspaceIgnore —— memoized 工作区忽略判定 + Markdown 标题定位 + 面板偏好列。
 *
 * 来源：vendor/bundle.pretty.js
 *   - [132108-132110]  `Kte`：keep=true 的判定结果包装
 *   - [132112-132141]  `Yfr`：单 URI 忽略判定本体（comment/output scheme 直通 keep；
 *                      wAe 相对化 → 无 workspaceFolder → false；EXe 聚合 →
 *                      jte 两道 glob（排除态/未排除态）→ respectGitIgnore &&
 *                      useIgnoreFiles 时 `git check-ignore`（5s 超时，cwd=workspace 根）；
 *                      git 不可用 → {value:true, keep:false}（保守排除且不缓存）；
 *                      任何异常 → keep=true 的 false
 *   - [132144]         `Lv = H$(Yfr, uri.toString())`：按 URI 记忆化
 *   - [131508-131522]  `H$`：keep=false 的结果不缓存（下次重算）的记忆化包装
 *   - [132258-132264]  `wAe`：非 file scheme 或 "/..." 外部路径 → 找不到 workspaceFolder
 *                      时改用 Uri.file(fsPath) 再试
 *   - [132146-132152]  `vXe`/`wXe`/`CXe`：最近活动文本编辑器列（模块级状态）
 *   - [132153-132155]  `xXe`：读面板偏好列
 *   - [132170-132245]  `TXe`：Markdown 标题 → 行号（跳 YAML frontmatter/围栏/HTML 注释，
 *                      ATX + setext 双形态，重名标题按序号后缀定位）
 *   - [132165]         `Yte`：标题 slug 归一（trim/小写/去标点 Zfr/连字符收边）
 *   - [132251-132254]  `Jfr`：标题文本先剥 markdown 链接语法
 *   - [132235-132244]  `AXe`/`Xfr`/`kXe`：setext 标题候选行判定
 *   - [132246-132250]  `kXe` 正文续行（132238-132241 为签名，132242-132250 为谓词）
 *
 * 原始压缩符号 → 新命名对照表：
 *   Kte → alwaysKeep          H$  → memoizeByUriKeep      Yfr → computeUriIgnored
 *   Lv  → createIsUriIgnored（wiring 侧以此为 IsUriIgnored 注入件）
 *   wAe → resolveUriForWorkspace   EXe → gatherExclusions（search/fileSearch）
 *   jte → matchExclusion（search/globMatcher）  Hte → GLOB_MATCH_OPTIONS
 *   vXe → rememberActiveEditor  wXe → lastActiveEditor   CXe → trackLastActiveTextEditorColumn
 *   xXe → getPreferredPanelViewColumn
 *   TXe → findMarkdownHeadingLine  Yte → slugifyHeading  Zfr → HEADING_STRIP_CHARS
 *   Jfr → stripMarkdownLinks   AXe → isSetextUnderlineCandidate  Xfr → isLongSetextCandidate
 *   kXe → isPlain proseHeadingLine
 *   Pn/Eu/fi（check-ignore 调用）→ execGit + SAFE_GIT_BASE_ARGS 装配（runCheckIgnore）
 *
 * 消费点：ActivationDeps.isUriIgnored / trackLastActiveTextEditorColumn、
 * AtMentionSearchLike.getPreferredPanelViewColumn / findMarkdownHeadingLine。
 */

import * as vscode from "vscode";
import { matchExclusion } from "./globMatcher";
import { gatherExclusions } from "./fileSearch";
import { execGit, type ExecGitResult } from "../git/execGit";

/** `Hte`（@131558）：glob 判定选项（大小写不敏感 + NFC 归一）。 */
const GLOB_MATCH_OPTIONS = { ignoreCase: true, normalizeUnicode: true } as const;

/** `Kte`（@132108-132110）：keep=true 包装。 */
function alwaysKeep(value: boolean): { value: boolean; keep: true } {
  return { value, keep: true };
}

/** check-ignore 超时（原 `fi`@58297 = 5000）。 */
const CHECK_IGNORE_TIMEOUT_MS = 5000;

/** ExecGitResult → 原 Pn 返回形状（exitCode 缺省回落 code）。 */
function toGitOutcome(result: ExecGitResult): { stdout: string; exitCode: number } {
  return { stdout: result.stdout, exitCode: result.exitCode ?? result.code };
}

/** `runCheckIgnore`：`git check-ignore <fsPath>`（cwd=workspace 根，失败返 null）。 */
async function runCheckIgnore(fsPath: string, cwdFsPath: string): Promise<{ stdout: string; exitCode: number } | null> {
  try {
    return toGitOutcome(await execGit("git", ["check-ignore", fsPath], { cwd: cwdFsPath, timeout: CHECK_IGNORE_TIMEOUT_MS }));
  } catch {
    return null;
  }
}

/**
 * `Yfr`（@132112-132141）：单 URI 忽略判定本体。
 */
async function computeUriIgnored(
  uri: vscode.Uri,
  getSetting: <T = unknown>(key: string) => T | undefined,
): Promise<boolean> {
  if (uri.scheme === "comment" || uri.scheme === "output") return true;
  try {
    const resolved = resolveUriForWorkspace(
      uri,
      (candidate) => vscode.workspace.getWorkspaceFolder(candidate),
      (fsPath) => vscode.Uri.file(fsPath),
    );
    const folder = vscode.workspace.getWorkspaceFolder(resolved);
    if (!folder) return false;
    const relativePath = vscode.workspace.asRelativePath(resolved, false);
    const {
      settingsPatterns,
      globalGitignorePatterns,
      globalGitignoreKept,
      workspaceGitignorePatterns,
      useIgnoreFiles,
    } = await gatherExclusions(resolved, (args) =>
      execGit("git", args, { cwd: folder.uri.fsPath, timeout: CHECK_IGNORE_TIMEOUT_MS }).then(toGitOutcome),
    );
    const keep = () => ({ value: true, keep: globalGitignoreKept });
    if (matchExclusion(relativePath, [...settingsPatterns, ...globalGitignorePatterns], "excluded", GLOB_MATCH_OPTIONS)) return keep().value;
    if (matchExclusion(relativePath, workspaceGitignorePatterns, "not-excluded", GLOB_MATCH_OPTIONS)) return keep().value;
    const respectGitIgnore = (getSetting<boolean>("respectGitIgnore") ?? true) as boolean;
    if (useIgnoreFiles && respectGitIgnore) {
      const result = await runCheckIgnore(resolved.fsPath, folder.uri.fsPath);
      if (result === null) return true;
      if (result.exitCode === 0) return keep().value;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * `wAe`（@132258-132264）：非 file scheme、绝对 "/..." 路径且按 URI 找不到
 * workspaceFolder 时，改以 Uri.file(fsPath) 再找一次（remote 场景的相对化）。
 */
function resolveUriForWorkspace(
  uri: vscode.Uri,
  findFolder: (candidate: vscode.Uri) => vscode.WorkspaceFolder | undefined,
  fileUri: (fsPath: string) => vscode.Uri,
): vscode.Uri {
  if (uri.scheme === "file" || !uri.path.startsWith("/") || findFolder(uri) !== undefined) return uri;
  const asFile = fileUri(uri.fsPath);
  return findFolder(asFile) !== undefined ? asFile : uri;
}

/**
 * `H$`（@131508-131522）：按 keyOf 记忆化；promise 落定后若 keep=false 且缓存
 * 仍是本次 promise，则删除（不缓存易变条目）。带 `.cache.clear()` 门面。
 */
function memoizeByUriKeep<A>(
  compute: (arg: A) => Promise<{ value: boolean; keep: boolean }>,
  keyOf: (arg: A) => string,
): ((arg: A) => Promise<boolean>) & { cache: { clear(): void } } {
  const cache = new Map<string, Promise<boolean>>();
  const memoized = (arg: A): Promise<boolean> => {
    const key = keyOf(arg);
    const pending = compute(arg).then(({ value, keep }) => {
      if (!keep && cache.get(key) === pending) cache.delete(key);
      return value;
    });
    cache.set(key, pending);
    return pending;
  };
  return Object.assign(memoized, { cache: { clear: () => cache.clear() } });
}

/**
 * `Lv`（@132144）：memoized isUriIgnored —— ActivationDeps.isUriIgnored 的本体。
 * @param getSetting claudeCode.* 设置读取（respectGitIgnore）
 */
export function createIsUriIgnored(getSetting: <T = unknown>(key: string) => T | undefined) {
  return memoizeByUriKeep(
    async (uri: vscode.Uri) => alwaysKeep(await computeUriIgnored(uri, getSetting)),
    (uri: vscode.Uri) => uri.toString(),
  );
}

// ============================================================================
// 最近活动文本编辑器列（CXe/xXe @132146-132155）
// ============================================================================

/** `wXe`（@132147）：最近一个带 viewColumn 的活动编辑器（模块级状态）。 */
let lastActiveEditor: vscode.TextEditor | undefined;

/** `vXe`（@132146）：记录活动编辑器（无列的编辑器不覆盖）。 */
function rememberActiveEditor(editor: vscode.TextEditor | undefined): void {
  if (editor?.viewColumn !== undefined) lastActiveEditor = editor;
}

/** `CXe`（@132149-132151）：初始化记录并订阅变更；返回取消订阅。 */
export function trackLastActiveTextEditorColumn(): vscode.Disposable {
  rememberActiveEditor(vscode.window.activeTextEditor);
  return vscode.window.onDidChangeActiveTextEditor(rememberActiveEditor);
}

/** `xXe`（@132153-132155）：读面板偏好列（模块级状态，供 AtMentionSearchLike）。 */
export function getPreferredPanelViewColumn(): number | undefined {
  return lastActiveEditor?.viewColumn;
}

// ============================================================================
// Markdown 标题 → 行号（TXe @132170-132245）
// ============================================================================

/** `Zfr`（@132164）：slug 归一时剔除的标点集合（ASCII 标点 + 全角标点）。 */
const HEADING_STRIP_CHARS =
  /[\]\[\!\/\'\"\#\$\%\&\(\)\*\+\,\.\:\;\<\=\>\?\@\\\^\{\|\}\~\`。，、；：？！…—·ˉ¨‘’“”々～‖∶＂＇｀｜〃〔〕〈〉《》「」『』．〖〗【】（）［］｛｝]/g;

/** `Yte`（@132165）：标题 slug（trim → 小写 → 去标点 → 连字符 → 剥首尾连字符）。 */
function slugifyHeading(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(HEADING_STRIP_CHARS, "")
    .replace(/^-+/, "")
    .replace(/-+$/, "");
}

/** `Jfr`（@132251-132254）：标题文本剥 markdown 链接语法（`[text](url)` → `text`）。 */
function stripMarkdownLinks(text: string): string {
  if (!text.includes("[")) return text;
  return text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
}

/** `kXe`（@132242-132250）：普通正文行（非空、非 ATX/setext/引用/列表/注释头）。 */
function isPlainProseHeadingLine(line: string): boolean {
  return (
    line.trim() !== "" &&
    !/^ {0,3}#{1,6}\s/.test(line) &&
    !/^ {0,3}(?:=+|-+)\s*$/.test(line) &&
    !/^ {0,3}(?:>|[-*+]\s|\d{1,9}[.)]\s)/.test(line) &&
    !/^ {0,3}<!--/.test(line)
  );
}

/** `AXe`（@132235-132237）：setext 下划线候选（≤1024 且为普通正文行）。 */
function isSetextUnderlineCandidate(line: string): boolean {
  return line.length <= 1024 && isPlainProseHeadingLine(line);
}

/** `Xfr`（@132238-132240）：setext 正文候选（>1024 才豁免，见 TXe 主循环）。 */
function isLongSetextCandidate(line: string): boolean {
  return line.length > 1024 && isPlainProseHeadingLine(line);
}

/** 标题行长度上限（原字面量 1024）。 */
const HEADING_MAX_LENGTH = 1024;

/**
 * `TXe`（@132170-132245）：Markdown 标题 → 行号（0 基输入文本，返回 1 基行号）。
 * 跳过 YAML frontmatter、代码围栏（```/~~~ 配对）与 HTML 注释块；ATX 与
 * setext（=/- 下划线，向前合并 ≤1024 的正文行）双形态；重名标题按出现序
 * 追加 "-1"/"-2" 后缀定位（GitHub slug 语义）。
 */
export function findMarkdownHeadingLine(text: string, heading: string): number | undefined {
  if (heading.length > HEADING_MAX_LENGTH) return;
  let slugCounts = new Map<string, number>();
  let target: string;
  try {
    target = slugifyHeading(decodeURIComponent(heading));
  } catch {
    target = slugifyHeading(heading);
  }
  if (target === "") return;
  const lines = text.split(/\r?\n/);
  let fenceChar: string | undefined;
  let fenceLength = 0;
  let inHtmlComment = false;
  let frontmatterEnd = 0;
  if (lines[0] !== undefined && /^---\s*$/.test(lines[0])) {
    for (let index = 1; index < lines.length; index++) {
      if (/^(?:---|\.\.\.)\s*$/.test(lines[index] as string)) {
        frontmatterEnd = index + 1;
        break;
      }
    }
  }
  const matchSlug = (headingText: string, lineNumber: number): number | undefined => {
    const slug = slugifyHeading(stripMarkdownLinks(headingText));
    const seen = slugCounts.get(slug) ?? 0;
    slugCounts.set(slug, seen + 1);
    return (seen === 0 ? slug : `${slug}-${seen}`) === target ? lineNumber : undefined;
  };
  for (let index = frontmatterEnd; index < lines.length; index++) {
    const line = lines[index] as string;
    if (inHtmlComment) {
      if (line.includes("-->")) inHtmlComment = false;
      continue;
    }
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1] as string;
      const info = fenceMatch[2] as string;
      if (fenceChar !== undefined) {
        if (marker[0] === fenceChar && marker.length >= fenceLength && info.trim() === "") {
          fenceChar = undefined;
          fenceLength = 0;
        }
        continue;
      }
      if (marker[0] !== "`" || !info.includes("`")) {
        fenceChar = marker[0];
        fenceLength = marker.length;
        continue;
      }
    }
    if (fenceChar !== undefined) continue;
    if (/^ {0,3}<!--/.test(line)) {
      if (!line.includes("-->")) inHtmlComment = true;
      continue;
    }
    if (line.length > HEADING_MAX_LENGTH) continue;
    const atxMatch = line.match(/^ {0,3}#{1,6}\s+(.*?)(?:\s+#+\s*)?$/);
    if (atxMatch) {
      const found = matchSlug(atxMatch[1] as string, index + 1);
      if (found !== undefined) return found;
      continue;
    }
    if (line.match(/^ {0,3}(?:=+|-+)\s*$/) && index > 0 && isSetextUnderlineCandidate(lines[index - 1] as string)) {
      let start = index - 1;
      let joinedLength = (lines[index - 1] as string).length;
      while (start > frontmatterEnd && isSetextUnderlineCandidate(lines[start - 1] as string) && joinedLength <= HEADING_MAX_LENGTH) {
        start--;
        joinedLength += (lines[start] as string).length + 1;
      }
      if (start > frontmatterEnd && isLongSetextCandidate(lines[start - 1] as string)) continue;
      while (start < index && /^(?: {4}| {0,3}\t)/.test(lines[start] as string)) start++;
      if (start === index) continue;
      if (joinedLength <= HEADING_MAX_LENGTH) {
        const joined = lines.slice(start, index).join(" ");
        const found = matchSlug(joined, start + 1);
        if (found !== undefined) return found;
      }
    }
  }
  return;
}
