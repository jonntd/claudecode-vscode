/**
 * overlay —— 叠加层/焦点子系统（原 @4991xxx-4992xxx：wR/Ioe/dH/CR/Akt/Dkt/Aoe/Nkt/SR/x7e/y7e/_5）。
 *
 * 语义（逐行对齐原版）：
 *   - wR：静态叠加层注册表（每个模态/_5 打开时 push，关闭时 splice）。
 *   - Ioe：动态叠加层 ref 列表（CR 按 visible 条件注册）。
 *   - dH：叠加层变更事件总线（emit 在注册/注销时触发，供 SR 订阅者重算）。
 *   - Rkt(list, requireVisible)：按 DOM 顺序取“最上层”的叠加层（后出现者胜）。
 *   - Aoe()：最上层可见叠加层元素；Nkt()：当前焦点所在的可见 role=dialog 元素。
 *   - SR()：是否任一叠加层/对话框存在（PermissionCard 延迟聚焦、ChatArea 输入框
 *           抢焦点的门控）。
 *   - x7e(fn)：有对话框在顶层时把焦点交给叠加层（返回是否已处理）。
 *   - y7e(entry)：按 entry.initialFocus() → ref.focus({preventScroll:true}) 定向聚焦。
 *   - _5(ref, initialFocus)：焦点陷阱 hook（Tab 循环 + 卸载焦点回归 + 窗口 focus 回归）。
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { holdAnnouncements, releaseAnnouncements } from "./announce";

/** Nwn —— 可聚焦元素选择器 */
export const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Mwn —— compareDocumentPosition 的 FOLLOWING 位 */
const DOM_POSITION_FOLLOWING = 4;

export interface OverlayEntry {
  ref: RefObject<HTMLElement | null>;
  initialFocus?: () => boolean;
  /** 该 entry 是否为静态注册（_5/模态）；false/省略 = 动态（CR） */
  static?: boolean;
}

/** Roe —— a 之后（DOM 顺序）是否还有 b */
export function Roe(a: Node, b: Node): boolean {
  return (a.compareDocumentPosition(b) & DOM_POSITION_FOLLOWING) !== 0;
}

/** Dkt —— 元素当前是否可见 */
export function Dkt(el: HTMLElement): boolean {
  if (typeof (el as HTMLElement & { checkVisibility?: () => boolean }).checkVisibility === "function") {
    return (el as HTMLElement & { checkVisibility: () => boolean }).checkVisibility();
  }
  return el.getClientRects().length > 0;
}

// ── 事件总线（原 dH = y0()） ──
const listeners = new Set<() => void>();
function emit(): void {
  for (const fn of [...listeners]) fn();
}
/** Akt —— 订阅叠加层变更，返回退订函数 */
export function subscribeOverlays(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** wR —— 静态叠加层（_5 打开的模态） */
const staticOverlays: OverlayEntry[] = [];
/** Ioe —— 动态叠加层 ref */
const dynamicOverlays: Array<RefObject<HTMLElement | null>> = [];

/** Rkt —— 取最上层叠加层（requireVisible=true 时跳过不可见者） */
function topmost(entries: OverlayEntry[], requireVisible: boolean): OverlayEntry | undefined {
  let best: OverlayEntry | undefined;
  for (const entry of entries) {
    const el = entry.ref.current;
    if (!el || !el.isConnected) continue;
    if (requireVisible && !Dkt(el)) continue;
    const bestEl = best?.ref.current;
    if (!bestEl || Roe(bestEl, el)) best = entry;
  }
  return best;
}

/** Pwn —— 最上层静态叠加层（不校验可见性） */
function topmostStatic(): OverlayEntry | undefined {
  return topmost(staticOverlays, false);
}

/** Aoe —— 最上层可见叠加层元素 */
export function topOverlay(): HTMLElement | undefined {
  const entries: OverlayEntry[] = [...staticOverlays, ...dynamicOverlays.map((ref) => ({ ref }))];
  return topmost(entries, true)?.ref.current ?? undefined;
}

/** Nkt —— 焦点所在的可见 role=dialog */
export function activeDialog(): HTMLElement | undefined {
  const el = (document.activeElement as HTMLElement | null)?.closest('[role="dialog"]') as HTMLElement | null;
  return el && Dkt(el) ? el : undefined;
}

/** SR —— 是否存在叠加层或对话框 */
export function hasOverlayOrDialog(): boolean {
  return topOverlay() !== undefined || activeDialog() !== undefined;
}

/** x7e —— 顶层对话框存在则把焦点交给叠加层 */
export function focusOverlayIfDialogActive(fn: (el: HTMLElement) => void): boolean {
  const overlay = topOverlay();
  const dialog = activeDialog();
  if (dialog && (!overlay || overlay.contains(dialog) || Roe(overlay, dialog))) return true;
  if (!overlay) return false;
  fn(overlay);
  return true;
}

/** Loe —— 元素是否处于静态叠加层栈顶（没有被后续模态覆盖） */
export function isTopmostStatic(el: HTMLElement): boolean {
  for (const entry of staticOverlays) {
    const other = entry.ref.current;
    if (other && other !== el && other.isConnected && Roe(el, other)) return false;
  }
  return true;
}

/** Toe —— 焦点位于 el 之外的其他对话框内 */
export function focusInOtherDialog(el: HTMLElement): boolean {
  const dialog = document.activeElement?.closest('[role="dialog"]');
  return dialog !== undefined && dialog !== null && dialog !== el && !el.contains(dialog) && Roe(el, dialog);
}

/** Eoe —— 文档是否有焦点 */
export function documentHasFocus(): boolean {
  return document.hasFocus();
}

/** y7e —— 定向聚焦（优先 entry.initialFocus） */
function focusEntry(entry: OverlayEntry): void {
  if (entry.initialFocus?.()) return;
  entry.ref.current?.focus({ preventScroll: true });
}

/**
 * CR —— 动态叠加层注册 hook（el 条件渲染时注册，卸载时注销并 emit）。
 * 用于自制模态（渲染 role=dialog 的容器）参与 Aoe/SR 判定。
 */
export function useOverlayRegistration(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useLayoutEffect(() => {
    if (!active) return;
    dynamicOverlays.push(ref);
    emit();
    return () => {
      const index = dynamicOverlays.indexOf(ref);
      if (index !== -1) dynamicOverlays.splice(index, 1);
      emit();
    };
  }, [ref, active]);
}

/**
 * _5 —— 焦点陷阱 hook。
 *   打开：挂起屏幕阅读器播报（Ikt）、注册静态叠加层、emit、必要时定向聚焦；
 *   关闭：注销并 emit、按“焦点是否仍在自己内部/文档是否有焦点”决定回归目标。
 *   此外：window focus 时若自己仍在栈顶且焦点不在内部 → 拉回。
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  initialFocus?: () => boolean,
): { trapTab: (event: React.KeyboardEvent) => void } {
  const initialRef = useRef(initialFocus);
  initialRef.current = initialFocus;
  const entryRef = useRef<OverlayEntry | null>(null);

  // 播报挂起：原 Z(()=>(Ikt(), () => Lkt()), [])
  useEffect(() => {
    holdAnnouncements();
    return () => {
      releaseAnnouncements();
    };
  }, []);

  const pullFocus = (source: "commit" | "window"): void => {
    const el = ref.current;
    const active = document.activeElement;
    const atBody = active === null || active === document.body;
    if (!el) return;
    if (!isTopmostStatic(el)) return;
    if (el.contains(active)) return;
    if (source === "window" ? !focusInOtherDialog(el) : !atBody) return;
    if (!documentHasFocus()) return;
    if (source === "window" && entryRef.current) focusEntry(entryRef.current);
    else el.focus({ preventScroll: true });
  };

  useLayoutEffect(() => {
    const entry: OverlayEntry = { ref, initialFocus: () => initialRef.current?.() ?? false, static: true };
    entryRef.current = entry;
    staticOverlays.push(entry);
    const previousFocus = document.activeElement;
    emit();
    const el = ref.current;
    if (el && isTopmostStatic(el) && documentHasFocus() && !el.contains(document.activeElement) && !focusInOtherDialog(el)) {
      focusEntry(entry);
    }
    return () => {
      const index = staticOverlays.indexOf(entry);
      if (index !== -1) staticOverlays.splice(index, 1);
      emit();
      entryRef.current = null;
      const active = document.activeElement;
      if (active !== null && active !== document.body && !(el && el.contains(active))) return;
      if (!documentHasFocus()) return;
      const restored = previousFocus instanceof HTMLElement && previousFocus !== document.body && previousFocus.isConnected;
      const top = topmostStatic();
      if (top) {
        const topEl = top.ref.current;
        if (restored && topEl && topEl.contains(previousFocus)) previousFocus.focus({ preventScroll: true });
        if (document.activeElement !== previousFocus) focusEntry(top);
        return;
      }
      if (restored) previousFocus.focus({ preventScroll: true });
    };
  }, [ref]);

  useLayoutEffect(() => {
    pullFocus("commit");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onWindowFocus = () => pullFocus("window");
    window.addEventListener("focus", onWindowFocus);
    return () => {
      window.removeEventListener("focus", onWindowFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function trapTab(event: React.KeyboardEvent): void {
    if (event.key !== "Tab") return;
    const items = Array.from(ref.current?.querySelectorAll(FOCUSABLE_SELECTOR) ?? []) as HTMLElement[];
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || active === ref.current) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || active === ref.current) {
      event.preventDefault();
      first.focus();
    }
  }

  return { trapTab };
}

/** Pwn 的公开包装（关闭后回到“仍在打开的下一个模态”） */
export function nextOpenModalFocus(): void {
  const top = topmostStatic();
  if (top) focusEntry(top);
}
