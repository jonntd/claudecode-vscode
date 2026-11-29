/**
 * i18n/engine.ts —— 有意添加(用户定制,非 1:1;原版无 i18n):webview UI 中文显示层。
 *
 * 机制:MutationObserver 兜底的纯显示层翻译——只改 DOM 文本节点与展示属性
 * (placeholder/title/aria-label/alt/data-placeholder/data-tooltip),不碰 store、
 * 出站载荷、协议键名 —— 协议基线与语义测试断言不受影响。
 * 词典见 ./zh(键 = 英文原文,经空白折叠 + 弯引号归一;值 = 中文显示)。
 *
 * 设计要点:
 *  - 幂等自愈:翻译结果(中文)不在词典键集 → 观察者重入无循环。React 重渲染
 *    覆写文本后观察者自动补翻;React 判定文本未变不写 DOM 时,中文保持不变。
 *  - 跳过区(pre, code, monaco, textarea, input, contenteditable,
 *    [data-engine-markdown]):代码内容与代理/引擎转写正文不翻——AI 输出可能恰好
 *    命中词典键,误翻用户要复制的正文。属性翻译仅跳 monaco/script/style
 *    (input/textarea 的 placeholder 照常翻译)。
 *  - 优雅降级:未收录文本原样显示;引擎任何异常不外抛(逐节点 try/catch)。
 *  - 挂载点:main.tsx 渲染完成后 installUiI18n()。门禁语义测试直接引组件源码
 *    (不经 main.tsx),引擎不参与 → 英文原样,断言不受影响;运行时烟雾/回放门禁
 *    跑真实 bundle 会装观察者,仅做零崩溃检查,兼容。
 */

import { ZH_TEXT, ZH_PATTERNS, type ZhPattern } from "./zh";

/** 需要翻译的展示属性 */
const ATTRS = [
  "placeholder",
  "title",
  "aria-label",
  "alt",
  "data-placeholder",
  "data-tooltip",
] as const;

/** 文本节点遍历跳过区(代码/编辑器/用户输入/引擎转写正文) */
const SKIP_TEXT_SELECTOR = [
  "script",
  "style",
  "noscript",
  "pre",
  "code",
  ".monaco-editor",
  "textarea",
  "input",
  "[contenteditable='true']",
  "[contenteditable='plaintext-only']",
  "[data-engine-markdown]",
].join(",");

/** 属性翻译跳过区(仅真正的代码环境) */
const SKIP_ATTR_SELECTOR = "script,style,.monaco-editor";

/** 键归一:空白折叠 + HTML 实体 + 弯单/双引号归直引号 */
export function normalizeUiKey(s: string): string {
  return s
    .replace(/\s+/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .trim();
}

/** 词典查询:精确键 → 标点/括号/省略号脱敏降级 → 数字/时间形态模式。命中返回中文,未命中 null */
export function lookupUiString(raw: string): string | null {
  const key = normalizeUiKey(raw);
  if (key.length === 0) return null;
  const direct = ZH_TEXT[key];
  if (direct !== undefined && direct !== key) return direct;

  // 末尾标点脱敏降级 (如 "Status:" -> 查 "Status" 命中 "状态" -> 返回 "状态:")
  if (/[?:!：？！]$/.test(key)) {
    const punct = key.slice(-1);
    const subKey = key.slice(0, -1).trim();
    const subDirect = ZH_TEXT[subKey];
    if (subDirect && subDirect !== subKey) {
      return subDirect + (punct === ":" || punct === "：" ? ":" : punct === "?" || punct === "？" ? "?" : punct);
    }
  }

  // 外层括号脱敏降级 (如 "(unchanged)" -> 查 "unchanged" 命中 "未更改" -> 返回 "(未更改)")
  if (/^\((.+)\)$/.test(key)) {
    const inner = key.slice(1, -1).trim();
    const subDirect = ZH_TEXT[inner];
    if (subDirect && subDirect !== inner) {
      return `(${subDirect})`;
    }
  }
  if (/^\[(.+)\]$/.test(key)) {
    const inner = key.slice(1, -1).trim();
    const subDirect = ZH_TEXT[inner];
    if (subDirect && subDirect !== inner) {
      return `[${subDirect}]`;
    }
  }

  // 复合括号降级 (如 "PreToolUse (Before tool execution)" -> 查 "PreToolUse" 与 "Before tool execution")
  const parenMatch = key.match(/^(.+?)\s*\((.+)\)$/);
  if (parenMatch) {
    const left = parenMatch[1].trim();
    const right = parenMatch[2].trim();
    const zhLeft = ZH_TEXT[left] ?? left;
    const zhRight = ZH_TEXT[right] ?? right;
    if (zhLeft !== left || zhRight !== right) {
      return `${zhLeft} (${zhRight})`;
    }
  }

  // 三句点与省略号互转降级 (如 "Loading..." -> 查 "Loading…" 命中 "加载中…")
  if (key.includes("...")) {
    const ellipsisKey = key.replace(/\.{3}/g, "…");
    const subDirect = ZH_TEXT[ellipsisKey];
    if (subDirect && subDirect !== ellipsisKey) return subDirect;
  }

  // 末尾省略号剥离降级 (如 "Working..." / "Working…" -> 查 "Working" 命中 "工作中" -> 返回 "工作中…")
  if (/(?:\.{3}|…)$/.test(key)) {
    const baseKey = key.replace(/(?:\.{3}|…)+$/, "").trim();
    const baseDirect = ZH_TEXT[baseKey];
    if (baseDirect && baseDirect !== baseKey) {
      return baseDirect.endsWith("…") || baseDirect.endsWith("...") ? baseDirect : `${baseDirect}…`;
    }
  }

  const patterns = ZH_PATTERNS as ZhPattern[];
  for (let i = 0; i < patterns.length; i++) {
    const [re, fn] = patterns[i];
    const m = key.match(re);
    if (m) {
      const out = fn(m);
      if (out && out !== key) return out;
    }
  }
  return null;
}

/** 翻译单个文本节点(保留首尾空白),命中返回 true */
export function translateTextNode(node: Text): boolean {
  const raw = node.nodeValue;
  if (!raw) return false;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
  if (!m) return false;
  const core = m[2];
  if (!core) return false;
  const zh = lookupUiString(core);
  const next = zh ?? (core.includes("Claude Code") ? core.replaceAll("Claude Code", "Gode Code") : null);
  if (!next) return false;
  try {
    node.nodeValue = m[1] + next + m[3];
  } catch {
    return false;
  }
  return true;
}

/** 翻译元素展示属性(placeholder/title/aria-label/…) */
export function translateElementAttrs(el: Element): boolean {
  if (el.closest(SKIP_ATTR_SELECTOR)) return false;
  let changed = false;
  for (let i = 0; i < ATTRS.length; i++) {
    const attr = ATTRS[i];
    const v = el.getAttribute(attr);
    if (!v) continue;
    const zh = lookupUiString(v);
    const next = zh ?? (v.includes("Claude Code") ? v.replaceAll("Claude Code", "Gode Code") : null);
    if (next) {
      try {
        el.setAttribute(attr, next);
        changed = true;
      } catch {
        /* 只读文档等边缘场景忽略 */
      }
    }
  }
  return changed;
}

/** 遍历子树翻译文本节点与展示属性;返回改动数 */
export function translateSubtree(root: Node): number {
  if (!root) return 0;
  const nt = root.nodeType;
  if (nt !== 1 /* ELEMENT */ && nt !== 9 /* DOCUMENT */ && nt !== 11 /* FRAGMENT */) return 0;
  if (typeof (root as Element).closest !== "function") return 0;
  const doc = (root as Element).ownerDocument;
  if (!doc || typeof doc.createTreeWalker !== "function") return 0;
  let count = 0;
  let walker: TreeWalker;
  try {
    walker = doc.createTreeWalker(root, 0xffffffff /* NodeFilter.SHOW_ALL */);
  } catch {
    return 0;
  }
  let n: Node | null;
  try {
    n = walker.nextNode();
  } catch {
    return 0;
  }
  while (n) {
    try {
      if (n.nodeType === 3 /* TEXT */) {
        const parent = (n as Text).parentElement;
        if (parent && !parent.closest(SKIP_TEXT_SELECTOR) && translateTextNode(n as Text)) count++;
      } else if (n.nodeType === 1 /* ELEMENT */) {
        if (translateElementAttrs(n as Element)) count++;
      }
    } catch {
      /* 单节点异常不中断整棵遍历 */
    }
    n = walker.nextNode();
  }
  return count;
}

/** 安装中文显示层:首遍全量 + MutationObserver 兜底(React 每次提交新文本都会补翻) */
let installed = false;
export function installUiI18n(doc: Document = document): void {
  if (installed) return;
  installed = true;
  if (doc.documentElement) doc.documentElement.dataset.uiI18n = "1";
  const start = () => {
    try {
      if (doc.body) translateSubtree(doc.body);
    } catch {
      /* 首遍失败不影响观察者 */
    }
    try {
      const mo = new MutationObserver((muts) => {
        for (let i = 0; i < muts.length; i++) {
          const m = muts[i];
          try {
            if (m.type === "characterData") {
              const t = m.target as Text;
              const parent = t.parentElement;
              if (parent && !parent.closest(SKIP_TEXT_SELECTOR)) translateTextNode(t);
            } else if (m.type === "attributes") {
              translateElementAttrs(m.target as Element);
            } else {
              const added = m.addedNodes;
              for (let j = 0; j < added.length; j++) {
                const node = added[j];
                if (node.nodeType === 3 /* TEXT */) {
                  const parent = (node as Text).parentElement;
                  if (parent && !parent.closest(SKIP_TEXT_SELECTOR)) translateTextNode(node as Text);
                } else if (node.nodeType === 1 /* ELEMENT */) {
                  translateSubtree(node);
                }
              }
            }
          } catch {
            /* 单条 mutation 异常不中断 */
          }
        }
      });
      mo.observe(doc.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: [...ATTRS],
      });
    } catch {
      /* 无 MutationObserver 环境(极老 jsdom)降级为仅首遍 */
    }
  };
  if (doc.body) start();
  else doc.addEventListener("DOMContentLoaded", start, { once: true });
}
