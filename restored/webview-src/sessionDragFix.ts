/**
 * sessionDragFix —— 会话列表拖拽禁用(第二十二轮,2026-11-30)。
 *
 * 用户报告:「把拖拽关了,感觉点击经常失效」—— 侧栏会话项是
 * `<button class="sessionItem_OOQiHg" draggable={...}>`(LFn @307902):
 * draggable=true 时按下鼠标稍有移动即启动 HTML5 拖拽,dragstart 之后
 * click 不再派发 —— 表现就是"点击经常失效"。会话拖拽排序的使用频率
 * 远低于点击切换会话,按用户指令整体禁用。
 *
 * 双保险:
 *   ① CSS `-webkit-user-drag: none`(Blink 对 CSS 与 draggable 属性
 *      冲突时以 CSS 为准,Images/链接/元素通吃);
 *   ② document 级 capture 阻断 dragstart(target 在会话项内则
 *      preventDefault) —— 即使 CSS 失效拖拽也无法启动,click 恢复可靠。
 *
 * 只拦会话项(.sessionItem_OOQiHg 哈希类),不碰编辑器/输入框等其余拖拽。
 * capture 委托不挂具体节点,React 重渲染列表也不失效;幂等安装。
 *
 * 点击救援(用户二次报告「点击后橘色那个切换不到」):pointerdown 记录、
 * pointerup 后一拍检查 —— 同行落点、位移 < 12px、真实 click 未到 →
 * row.click() 补发。治「行节点在 mousedown/mouseup 之间被 React 替换,
 * 两端不同节点导致 click 不派发」这类事件序列中断。
 */

export const SESSION_DRAG_FIX_CSS = `
/* 会话项禁用原生拖拽(第二十二轮):draggable 属性导致的拖拽启动会吞掉
   click —— 用户指令「把拖拽关了,点击经常失效」。CSS 一层: */
.sessionItem_OOQiHg {
  -webkit-user-drag: none;
}
`;

type WiredDoc = Document & {
  __cdsSessionDragWired?: boolean;
  __cdsRowPress?: {
    row: Element;
    x: number;
    y: number;
    id: number;
    clicked: boolean;
  } | null;
};

/* ═══ 点击救援(第二十二轮二次加固,用户报告「点击后橘色那个切换不到」) ═══
   流式 UI 里 React 重渲染可能在 mousedown 与 mouseup 之间把行节点整个替换
   —— 两端不在同一节点,浏览器不派发 click,激活就不发生(橘色不切换)。
   pointerdown 记录行与坐标;pointerup 后一拍检查:同一落点行、位移 < 12px
   (点击意图)、且没有真实 click 到来 → 手动 row.click() 补发。
   真实 click 正常时标记位已被 click 捕获监听置真,不会双发。 */
function installClickRescue(doc: Document): void {
  const d = doc as WiredDoc;
  doc.addEventListener(
    "pointerdown",
    (ev) => {
      const target = ev.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      const row = target.closest(".sessionItem_OOQiHg");
      /* 任何不接管的 pointerdown 都必须清掉上一轮 pending —— 否则陈旧记录
         会被后续 pointerup 误用(变异测试抓出的真 bug) */
      if (!row) {
        d.__cdsRowPress = null;
        return;
      }
      /* 若点击落在行内嵌套的独立交互控件(如归档/删除/重命名图标按钮)上,
         不接管整行救援,避免被吞时误触发外层切换会话 */
      const interactive = target.closest("button, [role='button'], a");
      if (interactive && interactive !== row && row.contains(interactive)) {
        d.__cdsRowPress = null;
        return;
      }
      if ((ev.button ?? 0) !== 0) {
        d.__cdsRowPress = null;
        return;
      }
      d.__cdsRowPress = {
        row,
        x: ev.clientX ?? 0,
        y: ev.clientY ?? 0,
        id: ev.pointerId ?? 0,
        clicked: false,
      };
    },
    true,
  );
  /* click 捕获:document capture 最先收到(比行内 stopPropagation 早),
     真实 click 无论最终派发给谁都算数 */
  doc.addEventListener(
    "click",
    () => {
      if (d.__cdsRowPress) d.__cdsRowPress.clicked = true;
    },
    true,
  );
  doc.addEventListener(
    "pointercancel",
    () => {
      d.__cdsRowPress = null;
    },
    true,
  );
  doc.addEventListener(
    "pointerup",
    (ev) => {
      const press = d.__cdsRowPress;
      if (!press || press.clicked) return;
      if (ev.pointerId !== undefined && ev.pointerId !== press.id) return;
      const target = ev.target as Element | null;
      if (!target || typeof target.closest !== "function") {
        d.__cdsRowPress = null;
        return;
      }
      const dx = (ev.clientX ?? 0) - press.x;
      const dy = (ev.clientY ?? 0) - press.y;
      if (dx * dx + dy * dy > 144) {
        d.__cdsRowPress = null;
        return; // 位移 ≥12px 是拖拽/框选意图,不补
      }
      const landed = target.closest(".sessionItem_OOQiHg");
      if (!landed) {
        d.__cdsRowPress = null;
        return;
      }
      const rowToClick = landed.isConnected
        ? landed
        : press.row.isConnected
          ? press.row
          : null;
      if (!rowToClick) return;
      setTimeout(() => {
        d.__cdsRowPress = null;
        if (press.clicked) return; // 真实 click 已派发(可能慢一拍)
        (rowToClick as HTMLElement).click(); // 补发被吞的那次点击
      }, 0);
    },
    true,
  );
}

/** 阻断会话项上的 dragstart(capture 委托,幂等)。返回是否新装了监听。 */
export function installSessionDragFix(doc: Document): boolean {
  try {
    enhanceSessionItems(doc);
  } catch {
    /* 无 DOM 环境静默 */
  }
  const d = doc as WiredDoc;
  if (d.__cdsSessionDragWired) return false;
  d.__cdsSessionDragWired = true;
  doc.addEventListener(
    "dragstart",
    (ev) => {
      const target = ev.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      if (target.closest(".sessionItem_OOQiHg")) {
        ev.preventDefault();
      }
    },
    true,
  );
  installClickRescue(doc);
  return true;
}

/** 给现有会话项兜底置 draggable=false(CSS/委托已足够,这是第三层)。 */
function enhanceSessionItems(doc: Document): void {
  for (const item of Array.from(doc.querySelectorAll(".sessionItem_OOQiHg"))) {
    if (item.getAttribute("draggable") !== "false") {
      item.setAttribute("draggable", "false");
    }
  }
}
