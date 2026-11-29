/**
 * announce —— 屏幕阅读器播报队列（原 @4990xxx-4991xxx：b7e/v7e/v5/Dwn/Ab/koe + _g/Ikt/Lkt/Tkt/_7e）
 *
 * 语义（逐行对齐原版）：
 *   - _g(text)：trim 后入队；超过 Dwn=5 丢最旧；无挂起定时器则立即 pump。
 *   - pump(cH)：队列空 → 停表；文档隐藏（visibilityState==="hidden"）→ 停表（等可见时续）；
 *     koe>0（有模态/焦点陷阱占用）→ 400ms 后重试；否则取一条写入 live region；
 *     文本与当前相同时追加一个空格（触发 aria-live 重播，同文重复也要读）。
 *   - Ikt/Lkt：占用计数 +1 / -1（释放时若无表且有队列则续 pump）。
 *   - Tkt：清空队列并停表（会话切换/卸载）。
 *   - _7e：渲染 role=implicit live region（class=visuallyHidden_ZQjaqw，aria-live=polite，aria-atomic=true）。
 */
import { createElement, useEffect } from "react";
import type { ReactElement } from "react";
import { StoreSignal } from "./store";

/** 原 b7e = Le("") —— 当前 live region 文本 */
export const announcementText = new StoreSignal("");
/** 原 v7e —— 每条播报驻留时长（ms） */
const DWELL_MS = 400;
/** 原 Dwn —— 队列上限 */
const QUEUE_CAP = 5;
/** 原 v5 —— 待播报队列 */
const queue: string[] = [];
/** 原 Ab —— 定时器句柄（undefined 表示未排程） */
let timer: ReturnType<typeof setTimeout> | undefined;
/** 原 koe —— 播报挂起计数（模态打开时 +1） */
let holdCount = 0;

/** 原 cH —— 队列泵 */
function pump(): void {
  if (queue.length === 0) {
    timer = undefined;
    return;
  }
  if (document.visibilityState === "hidden") {
    timer = undefined;
    return;
  }
  if (holdCount > 0) {
    timer = setTimeout(pump, DWELL_MS);
    return;
  }
  const text = queue.shift() as string;
  announcementText.value = announcementText.peek() === text ? `${text} ` : text;
  timer = setTimeout(pump, DWELL_MS);
}

/** 原 _g —— 播报一条（trim 后为空则忽略） */
export function announce(text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  queue.push(trimmed);
  if (queue.length > QUEUE_CAP) queue.shift();
  if (timer === undefined) pump();
}

/** 原 Ikt —— 挂起播报（焦点陷阱/模态开启） */
export function holdAnnouncements(): void {
  holdCount++;
}

/** 原 Lkt —— 解除挂起并续泵 */
export function releaseAnnouncements(): void {
  holdCount = Math.max(0, holdCount - 1);
  if (timer === undefined && queue.length > 0) pump();
}

/** 原 Tkt —— 清空播报队列 */
export function clearAnnouncements(): void {
  queue.length = 0;
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
}

/** 原 Ekt —— 文档可见性恢复时续泵 */
function resumeWhenVisible(): void {
  if (document.visibilityState === "visible" && timer === undefined && queue.length > 0) {
    timer = setTimeout(pump, DWELL_MS);
  }
}

/** 原 _7e —— visually hidden 播报区（AppShell 根内挂载） */
export function AnnouncementLiveRegion(): ReactElement {
  announcementText.value; // 订阅：文本变化触发重渲
  useEffect(() => {
    document.addEventListener("visibilitychange", resumeWhenVisible);
    return () => {
      document.removeEventListener("visibilitychange", resumeWhenVisible);
    };
  }, []);
  return createElement("div", {
    className: "visuallyHidden_ZQjaqw",
    "aria-live": "polite",
    "aria-atomic": "true",
    children: announcementText.value,
  });
}

/** 测试辅助：读取队列快照（不改变状态） */
export function __announcementQueue(): readonly string[] {
  return [...queue];
}
