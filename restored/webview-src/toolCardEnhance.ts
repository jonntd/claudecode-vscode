/**
 * toolCardEnhance —— 工具卡运行时增强(第十九轮 UI 增强,2026-11-29)。
 *
 * 官方 ToolCard(kse @269669)是 div.root_ZUQaOA > summary.toolSummary_ZUQaOA
 * + body 的裸结构:summary 不在 details 里,点击无折叠行为;标题只有文字,
 * 无图标、无状态标识;多工具并列时每张卡的 IN/OUT 全文永远展开,
 * 长对话被工具卡正文淹没。本模块在**运行时 DOM 层**补齐三件事,不触碰
 * 1:1 组件树(与 incipit 的 decorate 思路同源):
 *   ① 每类工具一个可识别图标(terminal/文件/铅笔/搜索/地球/机器人…),
 *      经 data-cds-tool 在 CSS 侧着色;
 *   ② summary 行尾追加**状态点**(第二十一轮,用户指令「状态用点就好了」:
 *     绿=完成 / 红=失败 / 灰呼吸=运行中)+ 旋转 chevron 指示折叠态;
 *     无 OUT 行的无输出类工具(Read/Todo 等)用「对话忙碌启发式」
 *     (官方 .spinnerRow 存在且本卡是最后一张)区分 running 与 done,
 *     不再永远显示"进行中";
 *   ③ 点击/回车折叠展开卡体(data-cds-collapsed):**一律默认折叠**
 *     (第二十轮用户指令:tool 区域默认保持折叠,不要自动展开;进行中的卡
 *     也折叠,点开才看输出)。手动碰过的卡重扫永不覆盖;唯一例外是正文含
 *     真实表单控件(文本框必须可见才能键入)的卡。
 *
 * 与 React 共存的四条纪律(这些节点由 React 管理,原体 kse/m("summary") ):
 *   - 注入的 icon/status/chevron 放进 header span **内部**(summary 是
 *     -webkit-box 纵向 + 双行钳制布局,summary 的直接子节点会被竖着堆,
 *     还会破坏 line-clamp);
 *   - React 更新 header 后若抹掉注入节点,MutationObserver 下一轮重扫自愈;
 *     每次装饰前先查重,保证幂等(同卡重复扫不重复注入);
 *   - 点击/键盘用 document 级委托监听(capture),不挂到会被替换的节点上;
 *     header 内的文件链接(a[href])/复制按钮点击不触发折叠;
 *   - 折叠状态与"用户手动碰过"记在 root 的 data 属性上,重扫永不覆盖
 *     手动状态;元素身份不变状态就不丢。
 */

/* ═══ CSS ═══ */

export const TOOL_CARD_ENHANCE_CSS = `
/* ═══ 工具卡增强:图标 / IN·OUT 状态点 / 折叠(运行时注入 data-cds-* ) ═══ */
.root_ZUQaOA {
  margin: 3px 0;
  padding: 4px 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.02);
}

.toolSummary_ZUQaOA {
  cursor: pointer;
  border-radius: 4px;
}
.toolSummary_ZUQaOA:focus-visible {
  outline: 1px solid rgba(255, 255, 255, 0.35);
  outline-offset: 2px;
}

/* 折叠:只藏 summary 以外的卡体(secondaryLine / toolBody / engine 包裹层) */
.root_ZUQaOA[data-cds-collapsed="1"] > *:not(.toolSummary_ZUQaOA) {
  display: none !important;
}

/* 图标:按工具类别着色(语义色板同 --incipit 一脉:琥珀/紫/蓝/青…) */
.cds-tool-icon {
  display: inline-flex;
  align-items: center;
  margin-right: 6px;
  vertical-align: -2px;
  color: var(--cds-tool-icon, #9aa0a6);
  flex: none;
}
svg.cds-tool-icon-svg {
  display: block;
}
.root_ZUQaOA[data-cds-tool="bash"]   { --cds-tool-icon: #e5a54b; }
.root_ZUQaOA[data-cds-tool="read"]   { --cds-tool-icon: #61afef; }
.root_ZUQaOA[data-cds-tool="edit"]   { --cds-tool-icon: #c678dd; }
.root_ZUQaOA[data-cds-tool="search"] { --cds-tool-icon: #56b6c2; }
.root_ZUQaOA[data-cds-tool="web"]    { --cds-tool-icon: #4fc1ff; }
.root_ZUQaOA[data-cds-tool="agent"]  { --cds-tool-icon: #b98cff; }
.root_ZUQaOA[data-cds-tool="todo"]   { --cds-tool-icon: #2fb287; }
.root_ZUQaOA[data-cds-tool="skill"]  { --cds-tool-icon: #ff7eb6; }
.root_ZUQaOA[data-cds-tool="ask"]    { --cds-tool-icon: #f0a020; }
.root_ZUQaOA[data-cds-tool="plan"]   { --cds-tool-icon: #c4a7ff; }
.root_ZUQaOA[data-cds-tool="mcp"]    { --cds-tool-icon: #8ab4f8; }

/* 状态点:summary 行尾小圆点(与官方时间线轨道左端的圆点位置不同、
   语义不同 —— 轨道点是行类型标记,这里是本卡结局)。三态:
   运行中(灰呼吸)/完成(绿)/失败(红),由 data-cds-status 驱动,
   状态判定用 busy 启发式(见 decorateCard ②) */
.cds-tool-status {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  margin-left: 8px;
  vertical-align: middle;
  flex: none;
  background: rgba(255, 255, 255, 0.28);
  animation: cds-tool-status-pulse 1.6s ease-in-out infinite;
}
.root_ZUQaOA[data-cds-status="ok"] .cds-tool-status {
  background: #3dd68c;
  animation: none;
}
.root_ZUQaOA[data-cds-status="error"] .cds-tool-status {
  background: #f2555a;
  animation: none;
}
.root_ZUQaOA[data-cds-status="running"] .cds-tool-status,
.root_ZUQaOA[data-cds-status="idle"] .cds-tool-status {
  background: rgba(255, 255, 255, 0.28);
}
@keyframes cds-tool-status-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

/* ═══ 前面的点(第二十一轮二次修订,用户指令「为什么前面还有点显示啊」) ═══
   官方时间线行 .timelineMessage_07S1Yg 的 ::before 圆点(灰/dotSuccess 绿/
   dotFailure 红/dotProgress 闪烁)**整列移除** —— 首次只藏含工具卡的行,
   用户截图指认思考行/纯文本回复行的前点仍在:凡重复必去,索性全列去掉,
   状态只看卡内注入的状态点。轨道竖线(:after)不是点,保留。
   visibility(与官方 marksUnpainted 同一约定)不动布局。 */
.timelineMessage_07S1Yg:before {
  visibility: hidden;
}

/* chevron:折叠朝右,展开朝下 */
.cds-tool-chevron {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
  vertical-align: middle;
  opacity: 0.6;
  transform: rotate(0deg);
  transition: transform 0.15s ease;
}
.root_ZUQaOA[data-cds-collapsed="1"] .cds-tool-chevron {
  transform: rotate(-90deg);
}

/* 亮色回滚:卡片描边/底色换深色系,运行中点换深灰(图标色相两种主题通用) */
body.vscode-light .root_ZUQaOA,
body.vscode-high-contrast-light .root_ZUQaOA {
  border-color: rgba(0, 0, 0, 0.12);
  background: rgba(0, 0, 0, 0.02);
}
body.vscode-light .toolSummary_ZUQaOA:focus-visible,
body.vscode-high-contrast-light .toolSummary_ZUQaOA:focus-visible {
  outline-color: rgba(0, 0, 0, 0.4);
}
body.vscode-light .root_ZUQaOA[data-cds-status="running"] .cds-tool-status,
body.vscode-light .root_ZUQaOA[data-cds-status="idle"] .cds-tool-status,
body.vscode-high-contrast-light .root_ZUQaOA[data-cds-status="running"] .cds-tool-status,
body.vscode-high-contrast-light .root_ZUQaOA[data-cds-status="idle"] .cds-tool-status {
  background: rgba(0, 0, 0, 0.3);
}
`;

/* ═══ 图标库(16 viewBox,stroke 继承 currentColor) ═══ */

const ICON_PATHS: Record<string, string> = {
  bash: '<path d="M2.5 5l3.5 3.5L2.5 12"/><path d="M8.5 12h5"/>',
  read: '<path d="M3.5 1.5h6L13 5v9.5h-9.5z"/><path d="M9.5 1.5V5H13"/>',
  edit: '<path d="M11.2 2.3l2.5 2.5L6.5 12l-3.3 1 1-3.3z"/>',
  search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.3 10.3L14 14"/>',
  web: '<circle cx="8" cy="8" r="6"/><path d="M2 8h12"/><path d="M8 2c2.2 2.6 2.2 9.4 0 12-2.2-2.6-2.2-9.4 0-12z"/>',
  agent: '<rect x="2.5" y="5" width="11" height="8" rx="2"/><path d="M8 2v3"/><path d="M5.5 9h.01M10.5 9h.01"/>',
  todo: '<path d="M2.5 4.5L4 6l2.5-2.5"/><path d="M8.5 4.5h5"/><path d="M2.5 10.5L4 12l2.5-2.5"/><path d="M8.5 11.5h5"/>',
  skill: '<path d="M8.5 1.5L3.5 9h3.5l-1 5.5 5.5-7.5H8z"/>',
  ask: '<circle cx="8" cy="8" r="6"/><path d="M6.2 6.3c0-1.1.9-1.9 1.8-1.9s1.8.7 1.8 1.7c0 1.3-1.8 1.5-1.8 2.9"/><path d="M8 11.3h.01"/>',
  plan: '<path d="M3.5 14V2"/><path d="M3.5 3h8.5l-2.2 2.5L12 8H3.5"/>',
  mcp: '<path d="M5.5 1.5v3M10.5 1.5v3"/><path d="M4 4.5h8V8a4 4 0 01-8 0z"/><path d="M8 12v2.5"/>',
  tool: '<rect x="2.5" y="3.5" width="11" height="9.5" rx="1.5"/><path d="M2.5 6.5h11"/>',
};

const ICON_SVG_TEMPLATE =
  '<svg class="cds-tool-icon-svg" viewBox="0 0 16 16" width="13" height="13" ' +
  'fill="none" stroke="currentColor" stroke-width="1.5" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">$P</svg>';

const CHEVRON_SVG =
  '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" ' +
  'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" ' +
  'stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';

/** 工具名 → 图标类别(同时驱动 CSS 着色与折叠策略) */
/**
 * UI 中文显示层(i18n/engine.ts)会翻译工具名文本节点,而本函数随后从 textContent
 * 反读来判类别 —— 只认英文时中文一律落到默认 "tool",工具卡图标与 data-cds-tool 全降级。
 * 这里按 zh.ts 的实际译法补一张中文别名表:修反读竞态的同时保留中文化定制
 * (另一种修法是把这些节点加进 SKIP_TEXT_SELECTOR 不翻译,但那样工具名会永久保持英文)。
 */
const TOOL_KIND_ALIASES_ZH: Record<string, string> = {
  代理: "agent",
  编辑: "edit",
  读取: "read",
  写入: "edit",
  任务: "agent",
  工具: "tool",
};

export function classifyToolKind(rawName: string): string {
  const raw = (rawName || "").trim();
  if (!raw) return "tool";
  const zh = TOOL_KIND_ALIASES_ZH[raw];
  if (zh !== undefined) return zh;
  const n = raw.toLowerCase();
  if (!n) return "tool";
  if (n.startsWith("mcp") || n.includes("mcp__")) return "mcp";
  switch (n) {
    case "bash":
    case "powershell":
      return "bash";
    case "read":
    case "readcoalesced":
      return "read";
    case "write":
    case "edit":
    case "notebookedit":
      return "edit";
    case "glob":
    case "grep":
    case "search":
    case "toolsearch":
      return "search";
    case "webfetch":
    case "websearch":
      return "web";
    case "agent":
    case "task":
      return "agent";
    case "todowrite":
      return "todo";
    case "skill":
      return "skill";
    case "askuserquestion":
      return "ask";
    case "exitplanmode":
      return "plan";
    default:
      return "tool";
  }
}

/* ═══ 装饰 ═══ */

function svgEl(doc: Document, kind: string): HTMLElement {
  const span = doc.createElement("span");
  span.className = "cds-tool-icon";
  span.innerHTML = ICON_SVG_TEMPLATE.replace(
    "$P",
    ICON_PATHS[kind] ?? ICON_PATHS.tool,
  );
  return span;
}

function statusEl(doc: Document): HTMLElement {
  const span = doc.createElement("span");
  span.className = "cds-tool-status";
  return span;
}

function chevronEl(doc: Document): HTMLElement {
  const span = doc.createElement("span");
  span.className = "cds-tool-chevron";
  span.innerHTML = CHEVRON_SVG;
  return span;
}

/**
 * 装饰 scope 内所有 .root_ZUQaOA。幂等:重复调用已装饰的卡只刷新
 * data 属性,不重复注入节点。返回有变动的卡数(测试用)。
 */
export function enhanceToolCards(scope: Document | Element): number {
  const doc: Document =
    scope.nodeType === 9
      ? (scope as Document)
      : ((scope as Element).ownerDocument ?? (scope as unknown as Document));
  let touched = 0;
  const cards = scope.querySelectorAll(".root_ZUQaOA");
  for (const card of Array.from(cards)) {
    if (decorateCard(doc, card as HTMLElement)) touched++;
  }
  return touched;
}

function decorateCard(doc: Document, card: HTMLElement): boolean {
  const summary = card.querySelector(".toolSummary_ZUQaOA");
  if (!summary) return false;
  const header = summary.firstElementChild;
  if (!header) return false;
  let changed = false;

  /* ① 类别 + 图标(注入 header span 内部,见文件头纪律) */
  const nameEl = header.querySelector(".toolNameText_ZUQaOA");
  const name = (nameEl?.textContent ?? header.textContent ?? "").trim();
  const kind = classifyToolKind(name.split(/\s+/)[0] ?? "");
  if (card.getAttribute("data-cds-tool") !== kind) {
    card.setAttribute("data-cds-tool", kind);
    changed = true;
  }
  if (!header.querySelector(":scope > .cds-tool-icon")) {
    header.insertBefore(svgEl(doc, kind), header.firstChild);
    changed = true;
  }

  /* ② 状态判定 v2(第二十轮):
     - OUT 行 → ok(有输出,完成);
     - 状态行(secondaryLine)含失败语义 → error;
     - 其余(无 OUT 行的 Read/Todo 等无输出类工具)用**对话忙碌启发式**区分:
       官方 .spinnerRow_07S1Yg 存在(对话在跑)且本卡是全页最后一张 → running;
       否则对话已推进到别处 → 完成(无输出也是终态,不能永远"运行中")。 */
  let hasOut = false;
  for (const label of Array.from(card.querySelectorAll(".toolBodyRowLabel_ZUQaOA"))) {
    if ((label.textContent ?? "").trim().toUpperCase() === "OUT") {
      hasOut = true;
      break;
    }
  }
  const secondary = card.querySelector(".secondaryLine_mLrg7g")?.textContent ?? "";
  const isError = /(failed|error|denied|rejected|拒绝|失败|错误)/i.test(secondary);
  let status: string;
  if (isError) {
    status = "error";
  } else if (hasOut) {
    status = "ok";
  } else {
    const busy = !!doc.querySelector(".spinnerRow_07S1Yg");
    const all = doc.querySelectorAll(".root_ZUQaOA");
    const isLast = all.length > 0 && all[all.length - 1] === card;
    status = busy && isLast ? "running" : "ok";
  }
  if (card.getAttribute("data-cds-status") !== status) {
    card.setAttribute("data-cds-status", status);
    changed = true;
  }

    /* ③ 尾部状态点(第二十一轮,用户指令「状态用点就好了」:第二十轮的文字
     改回点 —— 官方时间线轨道的圆点是行类型标记,不是状态,与本点不重复。
     颜色随 data-cds-status 变化,span 复用不重建)+ chevron。 */
  if (!header.querySelector(":scope > .cds-tool-status")) {
    header.appendChild(statusEl(doc));
    changed = true;
  }
  if (!header.querySelector(":scope > .cds-tool-chevron")) {
    header.appendChild(chevronEl(doc));
    changed = true;
  }

  /* ④ 折叠决策 v2(第二十轮,用户指令「tool 区域默认保持折叠,不要自动展开」):
     一律默认折叠 —— 进行中的卡也折叠(summary 上有状态点,点开可盯输出,
     但不许自作主张展开)。手动碰过的卡(data-cds-manual)恒尊重现值;
     唯一例外:正文含真实表单控件(文本框可见才能键入,折叠即坏功能)。 */
  const interactive = !!card.querySelector("input, textarea, select");
  const manual = card.getAttribute("data-cds-manual") === "1";
  const want = manual
    ? card.getAttribute("data-cds-collapsed") === "1"
      ? "1"
      : "0"
    : interactive
      ? "0"
      : "1";
  if (card.getAttribute("data-cds-collapsed") !== want) {
    card.setAttribute("data-cds-collapsed", want);
    changed = true;
  }

  /* ⑤ 无障碍:可聚焦 + aria-expanded 与折叠态同步 */
  const expanded = want === "0" ? "true" : "false";
  if (summary.getAttribute("aria-expanded") !== expanded) {
    summary.setAttribute("aria-expanded", expanded);
    changed = true;
  }
  if (!summary.hasAttribute("tabindex")) {
    summary.setAttribute("tabindex", "0");
    changed = true;
  }
  return changed;
}

/* ═══ 安装(document 级委托 + 重扫观察者) ═══ */

type WiredDoc = Document & { __cdsToolCardWired?: boolean };

function toggleCard(card: Element, summary: Element): void {
  card.setAttribute("data-cds-manual", "1");
  const collapsed = card.getAttribute("data-cds-collapsed") === "1";
  card.setAttribute("data-cds-collapsed", collapsed ? "0" : "1");
  summary.setAttribute("aria-expanded", collapsed ? "true" : "false");
}

/** 装饰现有卡 + 委托交互 + MutationObserver 重扫自愈。幂等,可重复调用。 */
export function installToolCardEnhancements(doc: Document): void {
  try {
    enhanceToolCards(doc);
  } catch {
    /* 无 DOM 环境静默 */
  }
  const d = doc as WiredDoc;
  if (d.__cdsToolCardWired) return;
  d.__cdsToolCardWired = true;

  /* 点击折叠:capture 委托,节点被 React 替换也不失效;
     header 里的文件链接/复制按钮(a[href]/button/[role=button])不触发折叠。
     注意 target 判定用鸭子类型而非 instanceof Element —— jsdom 跨 realm
     (测试 bundle 与 JSDOM window 各有一套 Element)instanceof 恒 false。 */
  doc.addEventListener(
    "click",
    (ev) => {
      const target = ev.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      const summary = target.closest(".toolSummary_ZUQaOA");
      if (!summary) return;
      if (target.closest('a[href], button, [role="button"], input, textarea, select')) {
        return;
      }
      const card = summary.closest(".root_ZUQaOA");
      if (!card) return;
      toggleCard(card, summary);
    },
    true,
  );

  /* 键盘:summary 聚焦后 Enter/Space 折叠展开 */
  doc.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      const target = ev.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      if (!target.classList.contains("toolSummary_ZUQaOA")) return;
      const card = target.closest(".root_ZUQaOA");
      if (!card) return;
      ev.preventDefault();
      toggleCard(card, target);
    },
    true,
  );

  /* React 抹掉注入节点/流式更新卡体后重扫(微任务去抖,幂等无抖动) */
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      try {
        enhanceToolCards(doc);
      } catch {
        /* 静默 */
      }
    }, 0);
  };
  const root = doc.body ?? doc.documentElement;
  if (root) {
    const obs = new MutationObserver(schedule);
    obs.observe(root, { childList: true, subtree: true });
  }
}
