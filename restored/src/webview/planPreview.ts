/**
 * planPreview —— Plan 评审 webview 面板（原始符号: V$ 及其模板/链接解析 @134343-135003）。
 *
 * 协议（与 webview 内嵌脚本一致，字符串照录）：
 *   入站（webview → 宿主）：`ready` / `comment{id,selectedText,sectionHeading,comment}` / `openLink{href}`
 *   出站（宿主 → webview）：`updateContent{html}` / `setFontSizes{chatFontSize,editorFontSize}` /
 *     `setCommentsEnabled{enabled}` / `removeComment{commentId}`
 *
 * 安全设计（原文注释要点）：
 *   - CSP `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-…'; img-src data:`
 *   - webview 内置 HTML 白名单净化器（ALLOWED_TAGS/ALLOWED_ATTRS，剥离 on* 与 javascript: URL）
 *   - 字体变量用 `--claude-*` 而非 `--vscode-*`（主题切换时 VSCode 会丢弃内联 --vscode-* 变量）
 *   - 链接只放行 `parseFilePath` 两种形状的文件链接；UNC/WSL/`??`/`/net/`/`/network/servers`
 *     路径一律拒绝（防穿越），路径须再次通过 decodeURIComponent 校验
 *
 * 命名对照：
 *   V$→PlanPreviewPanel  ah→readChatFontConfiguration  oJe→positiveFontSizeOr
 *   iJe/Mmr→PLAN_PREVIEW_HTML  Umr→renderMarkdown(Vn.parse=marked, 注入)  Fmr→buildHtml(Yo=nonce)
 *   aJe→parseFileLink  lJe→decodeFilePath  cJe→isUnsafePath  $mr→isUncOrBareWsl
 *   Bmr→isLiteralUncDevicePath  Hmr→isNfsNetworkPath  sJe→looksLikeFilePath  uJe→parseLinkTarget
 */

import * as crypto from "crypto";
import * as vscode from "vscode";

// ---------------------------------------------------------------------------
// 字体配置（原始 ah/oJe）
// ---------------------------------------------------------------------------

export interface PlanFontConfiguration {
  editorFontFamily: string;
  editorFontSize: number;
  editorFontWeight: string;
  chatFontSize: number;
  chatFontFamily: string;
}

/** `ah`：读 chat.editor/chat 字体配置（"default" → 各自回退串） */
export function readChatFontConfiguration(): PlanFontConfiguration {
  const editorConfig = vscode.workspace.getConfiguration("chat.editor");
  let editorFontFamily = editorConfig.get<string>("fontFamily") || "default";
  if (editorFontFamily === "default") editorFontFamily = "monospace";
  const chatConfig = vscode.workspace.getConfiguration("chat");
  let chatFontFamily = chatConfig.get<string>("fontFamily") || "default";
  if (chatFontFamily === "default") {
    chatFontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif";
  }
  return {
    editorFontFamily,
    editorFontSize: positiveFontSizeOr(editorConfig.get<number>("fontSize"), 12),
    editorFontWeight: editorConfig.get<string>("fontWeight") || "normal",
    chatFontSize: positiveFontSizeOr(chatConfig.get<number>("fontSize"), 13),
    chatFontFamily,
  };
}

/** `oJe`：正数字体号或默认值 */
function positiveFontSizeOr(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return parsed > 0 ? parsed : fallback;
}

/** markdown 渲染注入（原 Umr 内的 Vn.parse：vendor marked） */
export interface MarkdownParser {
  parse(markdown: string): string | Promise<string>;
}

/** nonce 生成注入（原 Yo，与 panelController 的 CSP nonce 同源逻辑） */
export type NonceGenerator = () => string;

const defaultNonceGenerator: NonceGenerator = () => crypto.randomBytes(16).toString("hex");

// ---------------------------------------------------------------------------
// 链接解析（原始 aJe/lJe/cJe/$mr/Bmr/Hmr/sJe/uJe）
// ---------------------------------------------------------------------------

export interface FileLinkTarget {
  filePath: string;
  location: { startLine?: number; endLine?: number; heading?: string };
}

interface ParsedLink {
  filePath: string;
  startLine?: number;
  endLine?: number;
  heading?: string;
}

/**
 * `aJe`：两种 href 形状（与 common-client/utils/parseFilePath.ts 保持一致）：
 *   1. `path`（可选 `:12`、`:12-20`、`#L12-L20`）
 *   2. `path#heading`（不含 `#` 的路径）
 */
function parseFileLink(href: string): ParsedLink | null {
  if (href.startsWith("//")) return null;
  const lineMatch = href.match(/^([^:#]+?)(?:[:#]L?(\d+)(?:-L?(\d+))?)?$/);
  if (lineMatch) {
    const [, filePath, startLine, endLine] = lineMatch;
    if (!looksLikeFilePath(filePath)) return null;
    return {
      filePath,
      startLine: startLine ? parseInt(startLine, 10) : undefined,
      endLine: endLine ? parseInt(endLine, 10) : undefined,
    };
  }
  const headingMatch = href.match(/^([^:#]+?)#([^#]+)$/);
  if (headingMatch) {
    const [, filePath, heading] = headingMatch;
    if (!looksLikeFilePath(filePath) || isUnsafePath(filePath)) return null;
    return { filePath, heading };
  }
  return null;
}

/** `lJe`：路径二次校验（解码 + 控制字符/反斜杠/UNC 拒绝） */
function decodeFilePath(filePath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(filePath);
  } catch {
    return null;
  }
  if (/[:\\\x00-\x1f\x7f-\x9f]/.test(decoded) || decoded.startsWith("//")) return null;
  if (isUnsafePath(decoded)) return null;
  return decoded;
}

/** `cJe`：UNC/WSL/`??` 设备路径/NFS 网络路径 判定 */
function isUnsafePath(path: string): boolean {
  return isUncOrBareWsl(path) || isNfsNetworkPath(path);
}

/** `$mr`：`\\…` UNC，或 `\\wsl$`/`\\wsl.localhost` 下空/点分发名 */
function isUncOrBareWsl(path: string): boolean {
  if (isLiteralUncDevicePath(path)) return true;
  if (!/^[\\/]{2}/.test(path)) return false;
  const match = /^[\\/]{2}wsl(?:\$|\.localhost)[\\/]([^\\/]*)/i.exec(path);
  return match === null || /^\.{0,2}[. ]*$/.test(match[1] ?? "");
}

/** `Bmr`：`\\??\…` 设备路径（含 `??` 在归一化后仍居首） */
function isLiteralUncDevicePath(path: string): boolean {
  if (/^[\\/]\?\?[\\/]/.test(path)) return true;
  if (!/^[\\/]/.test(path) || !path.includes("??")) return false;
  const segments: string[] = [];
  for (const segment of path.split(/[\\/]/)) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments[0] === "??";
}

/** `Hmr`：`/net/…` 或 `/network/servers/…`（macOS NFS 挂载）在 `..` 归一化后命中 */
function isNfsNetworkPath(path: string): boolean {
  let isAbsolute = path.startsWith("/");
  const segments: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (segments.length > 0) segments.pop();
      else isAbsolute = true;
      continue;
    }
    segments.push(segment);
    if (
      isAbsolute &&
      ((segments.length === 2 && segments[0].toLowerCase() === "net") ||
        (segments.length === 3 && segments[0].toLowerCase() === "network" && segments[1].toLowerCase() === "servers"))
    ) {
      return true;
    }
  }
  return false;
}

/** `sJe`：像不像文件路径（扩展名/目录段白名单/相对/分隔符） */
function looksLikeFilePath(value: string): boolean {
  return (
    value.startsWith("/") ||
    value.startsWith("./") ||
    value.startsWith("../") ||
    value.startsWith(".\\") ||
    value.startsWith("..\\") ||
    /\.[a-zA-Z0-9]{1,10}$/.test(value) ||
    value.endsWith("/") ||
    value.endsWith("\\") ||
    ((value.includes("/") || value.includes("\\")) &&
      /^(src|lib|test|tests|dist|build|node_modules|components|utils|services|api|assets|public|private|config|scripts|docs)$/i.test(
        value.split(/[/\\]/).pop() || "",
      ))
  );
}

/** `uJe`：href → 可信的目标（解析后再过一次路径校验） */
export function parseLinkTarget(href: string): FileLinkTarget | null {
  const parsed = parseFileLink(href);
  if (!parsed) return null;
  const decoded = decodeFilePath(parsed.filePath);
  if (decoded === null) return null;
  return {
    filePath: decoded,
    location: { startLine: parsed.startLine, endLine: parsed.endLine, heading: parsed.heading },
  };
}

// ---------------------------------------------------------------------------
// 面板（原始 V$）
// ---------------------------------------------------------------------------

export interface PlanComment {
  id: string;
  selectedText: string;
  sectionHeading: string;
  comment: string;
}

/** `PLAN_PREVIEW_HTML`（原始 iJe，全文照录；唯一占位符 {{NONCE}}） */
const PLAN_PREVIEW_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-{{NONCE}}'; img-src data:;">
<style>
  /* The host sends chat.fontSize and chat.editor.fontSize as the two --claude-
     variables. Not --vscode- names: VS Code drops every inline --vscode-*
     variable on a theme change. Prose sits 1px above the chat text, 14px at
     the setting's default. */
  html { --plan-font-size: calc(var(--claude-chat-font-size, 13px) + 1px); }
  body {
    font-family: var(--vscode-markdown-font-family, var(--vscode-font-family));
    font-size: var(--plan-font-size);
    line-height: 1.6;
    color: var(--vscode-editor-foreground);
    background: var(--vscode-editor-background);
    padding: 16px 24px;
    margin: 0;
  }
  h1, h2, h3, h4, h5, h6 {
    color: var(--vscode-editor-foreground);
    margin-top: 24px;
    margin-bottom: 8px;
    font-weight: 600;
  }
  h1 { font-size: 1.6em; border-bottom: 1px solid var(--vscode-panel-border); padding-bottom: 8px; }
  h2 { font-size: 1.3em; border-bottom: 1px solid var(--vscode-panel-border); padding-bottom: 6px; }
  h3 { font-size: 1.1em; }
  /* The webview host gives a bare <code> a matched textPreformat text and
     background pair; replacing only the background leaves white text on a
     light chip in High Contrast Light. So every code and pre rule sets both. */
  code {
    font-family: var(--vscode-editor-font-family);
    font-size: var(--claude-chat-editor-font-size, 13px);
    color: var(--vscode-textPreformat-foreground, var(--vscode-editor-foreground));
    background: var(--vscode-textPreformat-background, rgba(127, 127, 127, 0.15));
    padding: 2px 4px;
    border-radius: 3px;
  }
  pre {
    color: var(--vscode-editor-foreground);
    background: var(--vscode-textCodeBlock-background);
    padding: 12px;
    border-radius: 4px;
    overflow-x: auto;
  }
  pre code { color: inherit; background: none; padding: 0; }
  /* Code inside a link keeps the link color, which is unreadable on High
     Contrast Light's navy inline chip, so it sits on the block background. */
  a code { color: inherit; background: var(--vscode-textCodeBlock-background); }
  blockquote {
    border-left: 3px solid var(--vscode-textBlockQuote-border);
    margin: 8px 0;
    padding: 4px 12px;
    color: var(--vscode-textBlockQuote-foreground);
  }
  a { color: var(--vscode-textLink-foreground); }
  a:hover { color: var(--vscode-textLink-activeForeground); }
  ul, ol { padding-left: 32px; }
  li { margin: 4px 0; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid var(--vscode-panel-border); padding: 6px 12px; text-align: left; }
  th { background: var(--vscode-textCodeBlock-background); }
  hr { border: none; border-top: 1px solid var(--vscode-panel-border); margin: 16px 0; }
  /* A comment highlight keeps the text color of what it wraps (prose, an
     inline code chip, a link); the browser default is black, unreadable on
     High Contrast Light's navy chip. */
  mark {
    color: inherit;
    background: color-mix(in srgb, var(--vscode-editor-findMatchHighlightBackground, #ea5c0055) 60%, transparent);
    border-radius: 2px;
    padding: 1px 0;
    position: relative;
  }
  mark .comment-indicator {
    display: inline-block;
    width: 1.4em;
    height: 1.4em;
    background: var(--vscode-textLink-foreground);
    color: var(--vscode-editor-background);
    border-radius: 50%;
    font-size: calc(var(--plan-font-size) - 4px);
    line-height: 1.4em;
    text-align: center;
    margin-left: 2px;
    cursor: pointer;
    vertical-align: middle;
  }

  #comment-btn {
    position: absolute;
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
    border: none;
    padding: 4px 10px;
    border-radius: 4px;
    font-size: calc(var(--plan-font-size) - 2px);
    cursor: pointer;
    z-index: 100;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    display: none;
  }
  #comment-btn:hover { background: var(--vscode-button-hoverBackground); }

  #comment-input {
    position: absolute;
    background: var(--vscode-editorWidget-background);
    border: 1px solid var(--vscode-editorWidget-border, var(--vscode-panel-border));
    border-radius: 6px;
    padding: 12px;
    z-index: 101;
    width: 320px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.3);
    display: none;
  }
  #comment-input .selected-text-preview {
    font-size: calc(var(--plan-font-size) - 2px);
    color: var(--vscode-descriptionForeground);
    border-left: 2px solid var(--vscode-textBlockQuote-border);
    padding: 4px 8px;
    margin-bottom: 8px;
    max-height: 5em;
    overflow: hidden;
    white-space: pre-wrap;
    word-break: break-word;
  }
  #comment-input textarea {
    width: 100%;
    min-height: 60px;
    background: var(--vscode-input-background);
    color: var(--vscode-input-foreground);
    border: 1px solid var(--vscode-input-border, var(--vscode-panel-border));
    border-radius: 3px;
    padding: 6px 8px;
    font-family: var(--vscode-font-family);
    font-size: calc(var(--plan-font-size) - 1px);
    resize: vertical;
    box-sizing: border-box;
  }
  #comment-input textarea:focus { outline: 1px solid var(--vscode-focusBorder); }
  .comment-actions {
    display: flex;
    gap: 6px;
    margin-top: 8px;
    justify-content: flex-end;
  }
  .comment-actions button {
    padding: 4px 12px;
    border-radius: 3px;
    font-size: calc(var(--plan-font-size) - 2px);
    cursor: pointer;
    border: none;
  }
  .comment-actions .submit-btn {
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
  }
  .comment-actions .submit-btn:hover { background: var(--vscode-button-hoverBackground); }
  .comment-actions .cancel-btn {
    background: var(--vscode-button-secondaryBackground);
    color: var(--vscode-button-secondaryForeground);
  }
  .comment-actions .cancel-btn:hover { background: var(--vscode-button-secondaryHoverBackground); }

  #comment-banner {
    display: none;
    background: var(--vscode-editorWidget-background);
    border: 1px solid var(--vscode-editorWidget-border);
    border-radius: 4px;
    padding: 8px 12px;
    margin-bottom: 16px;
    font-size: calc(var(--plan-font-size) - 1px);
    color: var(--vscode-editor-foreground);
  }
  #comment-banner .banner-hint {
    opacity: 0.8;
    font-size: 0.85em;
  }
</style>
</head>
<body>
  <div id="comment-banner">
    <strong>Ready for review</strong>
    <div class="banner-hint">Select text to add comments on the plan</div>
  </div>
  <div id="content"></div>

  <div id="comment-btn">Add Comment</div>

  <div id="comment-input">
    <div class="selected-text-preview" id="selected-text-preview"></div>
    <textarea id="comment-textarea" placeholder="Add your feedback."></textarea>
    <div class="comment-actions">
      <button class="cancel-btn" id="cancel-btn">Cancel</button>
      <button class="submit-btn" id="submit-btn">Add Comment</button>
    </div>
  </div>

  <script nonce="{{NONCE}}">
    (function() {
      // Lightweight HTML sanitizer — allowlist of safe elements and attributes
      // for rendered markdown. Strips scripts, event handlers, and dangerous tags.
      var ALLOWED_TAGS = new Set([
        'h1','h2','h3','h4','h5','h6','p','br','hr','blockquote',
        'ul','ol','li','dl','dt','dd',
        'strong','em','b','i','u','s','del','ins','sub','sup','mark',
        'a','code','pre','kbd','var','samp',
        'table','thead','tbody','tfoot','tr','th','td','caption','colgroup','col',
        'img','figure','figcaption',
        'div','span','details','summary','input',
      ]);
      var ALLOWED_ATTRS = new Set([
        'href','src','alt','title','id','class','colspan','rowspan',
        'align','valign','scope','headers',
        'open','start','reversed','type',
        'width','height','checked','disabled',
      ]);

      function sanitizeHtml(html) {
        var doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
        sanitizeNode(doc.body.firstChild);
        return doc.body.firstChild.innerHTML;
      }

      function sanitizeNode(node) {
        var child = node.firstChild;
        while (child) {
          var next = child.nextSibling;
          if (child.nodeType === 1) { // Element
            var tag = child.tagName.toLowerCase();
            if (!ALLOWED_TAGS.has(tag)) {
              // Remove the element but keep its text content
              while (child.firstChild) {
                node.insertBefore(child.firstChild, child);
              }
              node.removeChild(child);
            } else {
              // Strip disallowed attributes
              var attrs = Array.from(child.attributes);
              for (var i = 0; i < attrs.length; i++) {
                var name = attrs[i].name.toLowerCase();
                if (!ALLOWED_ATTRS.has(name) || name.startsWith('on')) {
                  child.removeAttribute(attrs[i].name);
                }
                // Sanitize href/src — block javascript: URLs
                if ((name === 'href' || name === 'src') && /^\\s*javascript:/i.test(child.getAttribute(attrs[i].name) || '')) {
                  child.removeAttribute(attrs[i].name);
                }
              }
              sanitizeNode(child);
            }
          }
          child = next;
        }
      }

      const vscode = acquireVsCodeApi();
      const commentBtn = document.getElementById('comment-btn');
      const commentInput = document.getElementById('comment-input');
      const commentBanner = document.getElementById('comment-banner');
      const selectedTextPreview = document.getElementById('selected-text-preview');
      const textarea = document.getElementById('comment-textarea');
      const submitBtn = document.getElementById('submit-btn');
      const cancelBtn = document.getElementById('cancel-btn');
      const content = document.getElementById('content');

      let currentRange = null;
      let currentSelectedText = '';
      let commentCount = 0;
      let commentsEnabled = false;


      function findSectionHeading(node) {
        let current = node;
        while (current) {
          // Check previous siblings
          let sibling = current.previousElementSibling || current.previousSibling;
          while (sibling) {
            if (sibling.tagName && /^H[1-6]$/.test(sibling.tagName)) {
              return sibling.textContent || '';
            }
            sibling = sibling.previousElementSibling || sibling.previousSibling;
          }
          current = current.parentElement;
        }
        return '';
      }

      function hideCommentUI() {
        commentBtn.style.display = 'none';
        commentInput.style.display = 'none';
        textarea.value = '';
        currentRange = null;
        currentSelectedText = '';
      }

      document.addEventListener('mouseup', function(e) {
        if (!commentsEnabled) return;

        // Ignore clicks inside comment UI
        if (commentInput.contains(e.target) || commentBtn.contains(e.target)) {
          return;
        }

        const sel = window.getSelection();
        if (sel && sel.toString().trim() && sel.rangeCount > 0) {
          currentSelectedText = sel.toString().trim();
          currentRange = sel.getRangeAt(0).cloneRange();

          const rect = sel.getRangeAt(0).getBoundingClientRect();
          commentBtn.style.left = (rect.left + window.scrollX) + 'px';
          commentBtn.style.top = (rect.bottom + window.scrollY + 6) + 'px';
          commentBtn.style.display = 'block';
          commentInput.style.display = 'none';
        } else {
          // Small delay to allow button click to register
          setTimeout(function() {
            if (!commentInput.contains(document.activeElement)) {
              hideCommentUI();
            }
          }, 150);
        }
      });

      commentBtn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();

        if (!currentRange || !currentSelectedText) return;

        const rect = currentRange.getBoundingClientRect();

        // Truncate preview if too long
        const preview = currentSelectedText.length > 120
          ? currentSelectedText.slice(0, 120) + '\\u2026'
          : currentSelectedText;
        selectedTextPreview.textContent = preview;

        // Position input below the selection
        const inputLeft = Math.min(rect.left + window.scrollX, window.innerWidth - 350);
        commentInput.style.left = Math.max(8, inputLeft) + 'px';
        commentInput.style.top = (rect.bottom + window.scrollY + 8) + 'px';
        commentInput.style.display = 'block';
        commentBtn.style.display = 'none';

        textarea.focus();
      });

      submitBtn.addEventListener('click', function() {
        const commentText = textarea.value.trim();
        if (!commentText || !currentRange) return;

        const heading = findSectionHeading(currentRange.startContainer);

        const commentId = 'comment-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);

        // Highlight the commented text
        try {
          const mark = document.createElement('mark');
          mark.dataset.commentId = commentId;
          commentCount++;
          const indicator = document.createElement('span');
          indicator.className = 'comment-indicator';
          indicator.textContent = String(commentCount);
          indicator.title = commentText;

          currentRange.surroundContents(mark);
          mark.appendChild(indicator);
        } catch (e) {
          // surroundContents can fail if selection crosses element boundaries
          // In that case, just skip the highlight
        }

        vscode.postMessage({
          type: 'comment',
          id: commentId,
          selectedText: currentSelectedText,
          sectionHeading: heading,
          comment: commentText,
        });

        hideCommentUI();
        window.getSelection().removeAllRanges();
      });

      cancelBtn.addEventListener('click', function() {
        hideCommentUI();
      });

      // The href shapes parseFilePath's two patterns accept (keep in step with
      // common-client/utils/parseFilePath.ts): no ':' or '#' in the path, then
      // an optional :12, :12-20, #L12-L20 or #heading. The host parses it again.
      const fileLinkHref = /^[^:#]+(?:[:#]L?\\d+(?:-L?\\d+)?|#[^#]+)?$/;

      // A click on such a link asks the host to open the file, as in chat, unless
      // selected text overlaps the link (the comment gesture). VS Code's own
      // handler acts on any link click that reaches the window, so stop here.
      content.addEventListener('click', function(e) {
        const link = e.target.closest('a[href]');
        if (!link) return;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.toString().trim() && sel.containsNode(link, true)) return;
        const href = link.getAttribute('href');
        if (href.startsWith('//') || !fileLinkHref.test(href)) return;
        e.preventDefault();
        e.stopPropagation();
        vscode.postMessage({ type: 'openLink', href: href });
      });

      // Handle messages from extension host
      window.addEventListener('message', function(event) {
        const msg = event.data;
        if (msg.type === 'updateContent' && msg.html) {
          document.getElementById('content').innerHTML = sanitizeHtml(msg.html);
          commentCount = 0;
        } else if (msg.type === 'setCommentsEnabled') {
          commentsEnabled = !!msg.enabled;
          commentBanner.style.display = commentsEnabled ? 'block' : 'none';
          if (!commentsEnabled) {
            hideCommentUI();
          }
        } else if (msg.type === 'setFontSizes') {
          const rootStyle = document.documentElement.style;
          rootStyle.setProperty('--claude-chat-font-size', Number(msg.chatFontSize) + 'px');
          rootStyle.setProperty('--claude-chat-editor-font-size', Number(msg.editorFontSize) + 'px');
        } else if (msg.type === 'removeComment' && msg.commentId) {
          const mark = document.querySelector('mark[data-comment-id="' + msg.commentId + '"]');
          if (mark) {
            // Unwrap the mark: move its text content back into the DOM
            const parent = mark.parentNode;
            while (mark.firstChild) {
              // Skip the comment indicator span
              if (mark.firstChild.className === 'comment-indicator') {
                mark.removeChild(mark.firstChild);
              } else {
                parent.insertBefore(mark.firstChild, mark);
              }
            }
            parent.removeChild(mark);
          }
        }
      });

      // Enter submits, Shift+Enter inserts newline
      textarea.addEventListener('keydown', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          submitBtn.click();
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          hideCommentUI();
        }
      });
      // Signal to the extension that the webview is ready to receive messages
      vscode.postMessage({ type: 'ready' });
    })();
  </script>
</body>
</html>
`;

/** `Umr`：markdown → HTML（vendor marked；非字符串结果按空串处理） */
function renderMarkdown(markdown: string, parser: MarkdownParser): string {
  const html = parser.parse(markdown);
  return typeof html === "string" ? html : "";
}

/** `Fmr`：注入 nonce */
function buildHtml(nonce: NonceGenerator): string {
  return PLAN_PREVIEW_HTML.replaceAll("{{NONCE}}", nonce());
}

interface PlanPreviewPanelOptions {
  markdown: string;
  title: string;
  viewColumn: vscode.ViewColumn;
  commentsEnabled: boolean;
  onComment: ((comment: PlanComment) => void) | undefined;
  onOpenLink: ((href: string) => void) | undefined;
  markdownParser: MarkdownParser;
  nonceGenerator?: NonceGenerator;
}

/** `V$`：Plan 预览面板宿主（viewType "claudePlanPreview"） */
export class PlanPreviewPanel {
  panel: vscode.WebviewPanel;
  onComment: ((comment: PlanComment) => void) | undefined;
  onOpenLink: ((href: string) => void) | undefined;
  markdownContent: string;
  commentsEnabled: boolean;
  private disposeListeners: vscode.Disposable[] = [];
  private markdownParser: MarkdownParser;
  private nonceGenerator: NonceGenerator;

  private constructor(panel: vscode.WebviewPanel, options: PlanPreviewPanelOptions) {
    this.panel = panel;
    this.onComment = options.onComment;
    this.onOpenLink = options.onOpenLink;
    this.markdownContent = options.markdown;
    this.commentsEnabled = options.commentsEnabled;
    this.markdownParser = options.markdownParser;
    this.nonceGenerator = options.nonceGenerator ?? defaultNonceGenerator;
  }

  /** `create`：建面板 → 注入 HTML → 挂消息与字体配置监听 */
  static create(options: PlanPreviewPanelOptions): PlanPreviewPanel {
    const panel = vscode.window.createWebviewPanel(
      "claudePlanPreview",
      options.title,
      { viewColumn: options.viewColumn, preserveFocus: true },
      { enableScripts: true, retainContextWhenHidden: true, enableFindWidget: true },
    );
    panel.webview.html = buildHtml(options.nonceGenerator ?? defaultNonceGenerator);
    const instance = new PlanPreviewPanel(panel, options);

    panel.webview.onDidReceiveMessage((message: { type: string } & Record<string, unknown>) => {
      if (message.type === "ready") {
        instance.sendFontSizes();
        instance.updateContent(instance.markdownContent);
        instance.setCommentsEnabled(instance.commentsEnabled && instance.onComment !== undefined);
      } else if (message.type === "comment" && message.id && message.selectedText && message.comment) {
        instance.onComment?.({
          id: message.id as string,
          selectedText: message.selectedText as string,
          sectionHeading: (message.sectionHeading as string) ?? "",
          comment: message.comment as string,
        });
      } else if (message.type === "openLink" && typeof message.href === "string") {
        instance.onOpenLink?.(message.href);
      }
    });

    const fontListener = vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("chat.fontSize") || event.affectsConfiguration("chat.editor.fontSize")) {
        instance.sendFontSizes();
      }
    });
    panel.onDidDispose(() => fontListener.dispose());
    return instance;
  }

  setTitle(title: string): void {
    this.panel.title = title;
  }

  reveal(): void {
    this.panel.reveal(undefined, true);
  }

  updateContent(markdown: string): void {
    this.markdownContent = markdown;
    this.panel.webview.postMessage({ type: "updateContent", html: renderMarkdown(markdown, this.markdownParser) });
  }

  sendFontSizes(): void {
    const { chatFontSize, editorFontSize } = readChatFontConfiguration();
    this.panel.webview.postMessage({ type: "setFontSizes", chatFontSize, editorFontSize });
  }

  setCommentsEnabled(enabled: boolean): void {
    this.commentsEnabled = enabled;
    this.panel.webview.postMessage({ type: "setCommentsEnabled", enabled });
  }

  removeComment(commentId: string): void {
    this.panel.webview.postMessage({ type: "removeComment", commentId });
  }

  onDidDispose(listener: () => void): vscode.Disposable {
    const disposable = this.panel.onDidDispose(listener);
    this.disposeListeners.push(disposable);
    return disposable;
  }

  /** `detach`：面板移交/会话切换时摘除回调并停用评论 */
  detach(): void {
    this.onComment = undefined;
    this.onOpenLink = undefined;
    for (const listener of this.disposeListeners) listener.dispose();
    this.disposeListeners.length = 0;
    this.setCommentsEnabled(false);
  }

  dispose(): void {
    this.panel.dispose();
  }
}
