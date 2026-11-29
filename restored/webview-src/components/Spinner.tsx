/**
 * Spinner —— 忙碌指示器（原版 webview 逆向还原）。
 *
 * 原始符号（pretty.js 行号）：
 *   wae @278003  顶层包装：动词轮换 → PLe 展示
 *   MLe @278010  动词状态机：PLn 词典 → maxLen → 轮换间隔 [2000,3000,5000]
 *   PLe @278033  展示层：120ms 图标动画 + 文本翻转（FLn）+ aria 隐藏说明
 *   FLn @278168  文本逐字符翻转动画（rAF 40ms 节流；3 字符波前）
 *   zLn @278213  翻转字符选择：0→"▌"，1/2→随机("./_"→目标)，3→目标
 *   yae @278195  右侧补空格
 *   BLn @278201  原位替换
 *   xae @278225  随机取词
 *   ALe @277964  减少动效判定：matchMedia + body class MutationObserver
 *   PRt/ORt @277957  matchMedia("prefers-reduced-motion") / class 探测
 *
 * 常量（@278052/@278188-278190）：
 *   NLe = ["·","✢","*","✶","✻","✽"]；OLn = NLe[4]（reduce-motion 静态图标）
 *   BRt = NLe + reverse(NLe)（120ms 循环）
 *   DLn = "(prefers-reduced-motion: reduce)"；NLn = "vscode-reduce-motion"
 *   FRt = "Running start-up hooks"；NW = "Running UserPromptSubmit hooks"
 *   _ae 模块 = hc5dvw（container/icon/text）
 *   DLe @278083 = 82 个动词（逐字保留）
 *
 * hooks 语义：G=useRef B=useState Z=useEffect ut/At=useMemo AW=useEffect(间隔轮询)
 *           m/k=createElement
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { lookupUiString } from "../i18n/engine";

/* 样式模块（单行对象未入 styles.ts，本地内联） */
const _ae = {
  container: "container_hc5dvw",
  icon: "icon_hc5dvw",
  text: "text_hc5dvw",
} as const;
const q1 = { visuallyHidden: "visuallyHidden_ZQjaqw" } as const;

/* 动画常量 */
const NLe = ["·", "✢", "*", "✶", "✻", "✽"] as const;
const OLn = NLe[4]!; // reduce-motion 静态图标 "✻"
const BRt: string[] = [...NLe, ...[...NLe].reverse()];
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const REDUCED_MOTION_CLASS = "vscode-reduce-motion";
const STARTUP_HOOKS_TEXT = "Running start-up hooks";
export const SUBMIT_HOOKS_TEXT = "Running UserPromptSubmit hooks"; // 原 NW @278025（bAt 复用）

/** DLe @278083 —— 82 个 spinner 动词（逐字保留） */
const DLe: string[] = [
  "Accomplishing", "Actioning", "Actualizing", "Baking", "Booping", "Brewing",
  "Calculating", "Cerebrating", "Channeling", "Churning", "Clauding", "Coalescing",
  "Cogitating", "Computing", "Combobulating", "Concocting", "Considering", "Contemplating",
  "Cooking", "Crafting", "Creating", "Crunching", "Deciphering", "Deliberating",
  "Determining", "Discombobulating", "Doing", "Effecting", "Elucidating", "Enchanting",
  "Envisioning", "Finagling", "Flibbertigibbeting", "Forging", "Forming", "Frolicking",
  "Generating", "Germinating", "Hatching", "Herding", "Honking", "Ideating",
  "Imagining", "Incubating", "Inferring", "Manifesting", "Marinating", "Meandering",
  "Moseying", "Mulling", "Mustering", "Noodling", "Percolating", "Perusing",
  "Philosophizing", "Pontificating", "Pondering", "Processing", "Puttering", "Puzzling",
  "Reticulating", "Ruminating", "Schlepping", "Shimmying", "Simmering", "Smooshing",
  "Spelunking", "Spinning", "Stewing", "Sussing", "Synthesizing", "Thinking",
  "Tinkering", "Transmuting", "Unfurling", "Unraveling", "Vibing", "Wandering",
  "Whirring", "Wibbling", "Working", "Wrangling",
];

/** xae @278225 —— 随机取词 */
function pickRandom(items: string[]): string {
  return items[Math.floor(Math.random() * items.length)]!;
}

/** PLn @277998 —— 词典合成（replace/append） */
function resolveVerbs(config: { mode?: string; verbs?: string[] } | undefined): string[] {
  if (!config) return DLe;
  const verbs = config.verbs ?? [];
  if (config.mode === "replace") return verbs.length > 0 ? verbs : DLe;
  return [...DLe, ...verbs];
}

/* ------------------------------------------------------------------ */
/* 减少动效判定（PRt/ORt/ALe @277957-277993）                            */
/* ------------------------------------------------------------------ */

function matchReducedMotion(): MediaQueryList | undefined {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
  return window.matchMedia(REDUCED_MOTION_QUERY);
}
function bodyHasReduceClass(): boolean {
  return document.body.classList.contains(REDUCED_MOTION_CLASS);
}

function useReducedMotion(): boolean {
  const [mediaMatches, setMediaMatches] = useState(() => matchReducedMotion()?.matches ?? false);
  const [classMatches, setClassMatches] = useState(() => bodyHasReduceClass());
  useEffect(() => {
    const media = matchReducedMotion();
    if (!media) return;
    const onChange = (e: MediaQueryListEvent) => setMediaMatches(e.matches);
    media.addEventListener("change", onChange);
    setMediaMatches(media.matches);
    return () => media.removeEventListener("change", onChange);
  }, []);
  useEffect(() => {
    const refresh = () => setClassMatches(bodyHasReduceClass());
    refresh();
    const observer = new MutationObserver(refresh);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return mediaMatches || classMatches;
}

/* ------------------------------------------------------------------ */
/* 文本翻转动画（FLn @278168）                                          */
/* ------------------------------------------------------------------ */

/** yae @278195 —— 右侧补空格至目标宽 */
function padTo(text: string, width: number): string {
  if (text.length >= width) return text;
  return text + " ".repeat(width - text.length);
}

/** BLn @278201 —— 原位替换 */
function replaceAt(text: string, index: number, char: string): string {
  if (index < 0 || index >= text.length) return text;
  return text.slice(0, index) + char + text.slice(index + 1);
}

/** zLn @278213 —— 翻转字符选择（波前 3 字符） */
function flipChar(current: string, target: string, waveOffset: number): string {
  if (target === " ") return " ";
  switch (waveOffset) {
    case 3:
      return target;
    case 2:
      return pickRandom([".", "_", target]);
    case 1:
      return pickRandom([".", "_", target]);
    case 0:
      return "▌";
    default:
      return target;
  }
}

/** FLn @278168 —— 逐字符翻转（rAF 40ms 节流；reduce-motion 直接定格） */
function useScrambleText(text: string, width: number, instant: boolean): string {
  const [display, setDisplay] = useState(() => (instant ? padTo(text, width) : " ".repeat(width)));
  const stateRef = useRef({ index: 0, targetText: padTo(text, width) });
  useEffect(() => {
    stateRef.current.index = 0;
    stateRef.current.targetText = padTo(text, width);
    if (instant) {
      setDisplay(stateRef.current.targetText);
      return;
    }
    setDisplay((prev) => padTo(prev, width).slice(0, width));
    let raf: number | null = null;
    let lastAt = 0;
    const FRAME_MS = 40;
    const step = (now: number) => {
      if (now - lastAt < FRAME_MS) {
        raf = requestAnimationFrame(step);
        return;
      }
      lastAt = now;
      const idx = stateRef.current.index;
      // 波前走完目标文本即停止
      if (idx - 3 >= stateRef.current.targetText.length) {
        raf = null;
        return;
      }
      stateRef.current.index++;
      setDisplay((prev) => {
        let out = prev;
        for (let offset = 0; offset <= 3; offset++) {
          const pos = idx - offset;
          if (pos >= 0 && pos < stateRef.current.targetText.length) {
            out = replaceAt(out, pos, flipChar(out[pos]!, stateRef.current.targetText[pos]!, offset));
          }
        }
        return out;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, [text, width, instant]);
  return display;
}

/* ------------------------------------------------------------------ */
/* 动词轮换（MLe @278010）                                              */
/* ------------------------------------------------------------------ */

export interface SpinnerVerbsConfig {
  mode?: string;
  verbs?: string[];
}

export function useSpinnerWord(config: SpinnerVerbsConfig | undefined): { word: string; maxLen: number } { // 原 MLe @278010（bAt 复用）
  const verbs = useMemo(() => resolveVerbs(config), [config]);
  const maxLen = useMemo(() => Math.max(...verbs.map((v) => v.length)), [verbs]);
  const [word, setWord] = useState(() => pickRandom(verbs));
  // 轮换间隔按命中次数递增：2000 → 3000 → 5000 → 稳定 5000（AW @278016）
  useEffect(() => {
    let hits = 0;
    const tick = () => {
      setWord(pickRandom(verbs));
      const delays = [2000, 3000, 5000];
      return delays[hits] ?? 5000;
    };
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        hits++;
        setWord(pickRandom(verbs));
        schedule();
      }, tick());
    };
    schedule();
    return () => clearTimeout(timer);
  }, [verbs]);
  return { word, maxLen };
}

/* ------------------------------------------------------------------ */
/* 展示层（PLe @278033）                                                */
/* ------------------------------------------------------------------ */

export interface SpinnerProps {
  spinnerVerbsConfig?: SpinnerVerbsConfig;
  size?: number;
  permissionMode?: string;
  status?: string;
  startupHooksRunning?: number;
  userPromptSubmitHooksRunning?: boolean;
  prefersReducedMotionSetting?: boolean;
  /** bAt @280494 以署名徽标 Fragment 为 label 传入 → ReactNode */
  label?: ReactNode;
}

/** PLe —— 展示层（wae 组合后的形态） */
export function SpinnerDisplay({ // 原 PLe @278033（bAt 复用）
  size = 16,
  permissionMode,
  status,
  startupHooksRunning = 0,
  userPromptSubmitHooksRunning = false,
  prefersReducedMotionSetting,
  word,
  maxLen,
  label,
}: Omit<SpinnerProps, "spinnerVerbsConfig"> & { word: string; maxLen: number }): ReactNode {
  const reduced = useReducedMotion() || prefersReducedMotionSetting === true;
  const [iconIndex, setIconIndex] = useState(0);
  useEffect(() => {
    if (reduced) return; // reduce-motion：静态 ✻，不循环
    const timer = setInterval(() => {
      setIconIndex((prev) => (prev + 1) % BRt.length);
    }, 120);
    return () => clearInterval(timer);
  }, [reduced]);
  // 文本覆盖：compacting > 启动 hook > 提交 hook > 轮换动词
  let text = word;
  if (status === "compacting") text = "Compacting";
  else if (startupHooksRunning > 0) text = STARTUP_HOOKS_TEXT;
  else if (userPromptSubmitHooksRunning) text = SUBMIT_HOOKS_TEXT;
  const withDots = text + "...";
  const i18nActive = typeof document !== "undefined" && document.documentElement?.dataset?.uiI18n === "1";
  const displayTarget = i18nActive ? (lookupUiString(withDots) ?? withDots) : withDots;
  const display = useScrambleText(
    displayTarget,
    i18nActive ? displayTarget.length : Math.max(maxLen + 3, displayTarget.length),
    reduced || text === SUBMIT_HOOKS_TEXT || i18nActive,
  );
  const ariaText =
    status === "compacting"
      ? "Compacting conversation"
      : startupHooksRunning > 0
        ? STARTUP_HOOKS_TEXT
        : userPromptSubmitHooksRunning
          ? SUBMIT_HOOKS_TEXT
          : "Claude is working";
  return (
    <div className={_ae.container} data-permission-mode={permissionMode}>
      <span aria-hidden="true" className={_ae.icon} style={{ fontSize: `${size}px` }}>
        {reduced ? OLn : BRt[iconIndex]}
      </span>
      <span aria-hidden="true" className={_ae.text}>
        {label ?? display}
      </span>
      <span className={q1.visuallyHidden}>{ariaText}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* wae @278003 —— 顶层入口                                              */
/* ------------------------------------------------------------------ */

export function Spinner(props: SpinnerProps): ReactNode {
  const { spinnerVerbsConfig, ...rest } = props;
  const { word, maxLen } = useSpinnerWord(spinnerVerbsConfig);
  return SpinnerDisplay({ ...rest, word, maxLen });
}

export default Spinner;
