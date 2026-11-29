/**
 * PermissionCard —— 工具权限请求卡（原版 webview 逆向还原）。
 *
 * 原始符号：lNt @287535-288005（~470 行）。
 * 卡片结构：permissionRequestContainer（qlaBag 模块）
 *   ├ 背景层 + 折叠按钮（mse，可 foldsToTitle）
 *   ├ 内容区（HAn @288005,真身 PermissionCardParts;调用点 @287927 第三参
 *   │  传 setEditedInputs setter,值 editedInputs 由 Be/tt/De/at 消费）
 *   └ 按钮区：
 *     [1] Yes（ExitPlanMode → "Yes, and use auto mode"/"Yes, and auto-accept"；
 *         AskUserQuestion → "Submit answers"；plan 模式隐藏）
 *     [2] Yes + 建议（suggestions 存在时；ExitPlanMode → "Yes, and manually
 *         approve edits"；否则 UAn 建议描述 + 目的地 ArrowLeft/Right 轮换）
 *     [3] No（plan 模式 → "Send feedback and keep planning"/"No, keep planning"）
 *     + 拒绝理由输入框（Enter/Esc → reject；plan 注释拼入 userFeedback）
 *   └ keyboardHints "Esc to cancel"
 *
 * 键盘（Ot @287713）：nNt 路由 claim/leave；数字键直达按钮（defaultToNo 时
 * 焦点预置 No）；Enter 触发焦点按钮；Esc=拒绝；ArrowUp/Down 循环焦点；
 * ArrowLeft/Right 在建议目的地轮换（mTe）并播报（_g(XW[dest])）。
 *
 * Diff 接受链（fTe）：Write/Edit + 非 FULL_EDITOR + 无用户修改输入 →
 * acceptDiff(channelId, filePath, diffToken)，失败回退 e.accept(inputs)。
 * plan 注释拼入 userFeedback/userComments 并逐条 removePlanComment。
 *
 * 焦点管理：inert 切换（stackInputActive 弹层时冻结）、500ms 延迟聚焦、
 * focusin 同步 data-focused-index、折叠恢复记录焦点元素（We）。
 *
 * 拒绝消息常量（@267260-267266）：
 *   Kw  = 工具被拒（无理由）
 *   VEe = 用户留在 plan 模式
 *   H5  = 工具被拒（附理由）
 *
 * hooks 语义：G=useRef B=useState Z=useEffect At=useMemo
 *           ni=useLayoutEffect nc=useId m/k=createElement(lNt 无 useSignals 订阅)
 */

import { acceptDiffWithFallback } from "../permissionDiff"; // PAn/fTe @5577493/5576974 真身
import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { HostContext } from "./MessageRow";
import {
  HAn,
  UAn,
  mTe,
  iNt,
  oNt,
  XW,
  Xae,
  Qae,
  zAn,
} from "./PermissionCardParts";
import { JH, mse } from "./PermissionCardParts";
import { announce } from "../announce";
import { documentHasFocus, hasOverlayOrDialog, subscribeOverlays, topOverlay } from "../overlay";

/* 样式模块：ui（qlaBag，权限卡 19 类 @267231——抽取遗漏，本地内联） */
const ui = {
  permissionRequestContainer: "permissionRequestContainer_qlaBag",
  permissionRequestContainerBackground: "permissionRequestContainerBackground_qlaBag",
  permissionRequestContent: "permissionRequestContent_qlaBag",
  permissionRequestHeader: "permissionRequestHeader_qlaBag",
  foldButton: "foldButton_qlaBag",
  folded: "folded_qlaBag",
  foldsToTitle: "foldsToTitle_qlaBag",
  buttonContainer: "buttonContainer_qlaBag",
  keyboardHints: "keyboardHints_qlaBag",
  skillNote: "skillNote_qlaBag",
  permissionPath: "permissionPath_qlaBag",
  permissionRequestInput: "permissionRequestInput_qlaBag",
  permissionRequestDescription: "permissionRequestDescription_qlaBag",
  chevron: "chevron_qlaBag",
  inputJson: "inputJson_qlaBag",
  button: "button_qlaBag",
  rejectMessageInput: "rejectMessageInput_qlaBag",
  shortcutNum: "shortcutNum_qlaBag",
  destinationLink: "destinationLink_qlaBag",
} as const;

/* 原体 @267231-267251:qlaBag 恰 19 类、无 primary 导出——ui.primary === undefined,
   原版按钮类名字面渲染 "undefined" token(@287947 `${ui.button} ${ui.primary}`、
   @287975 No 按钮 `${ui.button} ${h ? ui.primary : ""}`),1:1 保留不归一(审计 1e) */
const uiPrimary: string | undefined = (ui as { primary?: string }).primary;

/* 拒绝消息常量（@267260-267266，原符号保留） */
const Kw =
  "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed.";
const VEe = "User chose to stay in plan mode and continue planning";
const H5 =
  "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). The user provided the following reason for the rejection: ";

/* 工具名常量（@8911-8916） */
const Vk = "ExitPlanMode";
const i8 = "Write";
const n8 = "Edit"; // TODO: 原符号核对
const sc = "AskUserQuestion";

/* 单类样式模块：q1（ZQjaqw visuallyHidden） */
const q1 = { visuallyHidden: "visuallyHidden_ZQjaqw" } as const;

/* 待还原子组件/辅助（调用形态 1:1，实现按行号还原） */
function pc(symbol: string, line: number) {
  const C = (_props: Record<string, unknown>) => null;
  C.displayName = `${symbol}@${line}`;
  return C;
}
const Mse = mse;

/** 辅助占位（非组件） */
/** nNt @2877xx —— 权限卡键盘路由（claim/leave/answer） */
const nNt = ((e: {
  key: string;
  repeat: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  folded: boolean;
  inTextField: boolean;
  onOwnButton: boolean;
}) => {
  if (e.repeat && !e.inTextField && (e.key === "Enter" || e.key === "Escape" || /^[0-9]$/.test(e.key))) return "claim";
  if (e.folded) return e.key === "Escape" && !e.metaKey && !e.ctrlKey ? "claim" : "leave";
  if (e.onOwnButton && e.key === "Enter") return "leave";
  return "answer";
}) as unknown as (o: {
  key: string;
  repeat: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  folded: boolean;
  inTextField: boolean;
  onOwnButton: boolean;
}) => "claim" | "leave" | "answer";
/** L0 @190692 —— 文本域判定:!e → false;INPUT/TEXTAREA 标签名 → true;
 *  其余看 e.isContentEditable === !0(contentEditable 元素让位延迟聚焦) */
const L0 = ((t: unknown) => {
  if (!t) return false;
  const el = t as HTMLElement;
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return true;
  return el.isContentEditable === true;
}) as unknown as (t: unknown) => boolean;
const Xae_d = Xae; // 已还原（import）
/** _g —— 屏幕阅读器播报（真身：webview-src/announce.ts 队列泵） */
const _g = announce;
const fTe = acceptDiffWithFallback; // fTe @5576974 —— 真身见 ../permissionDiff

/** Aoe @4991885 —— 最上层可见叠加层元素（overlay.ts 全局注册表） */
const Aoe = topOverlay;
/** Akt @2877xx —— 订阅叠加层变更（overlay.ts 事件总线，替代占位 no-op） */
const Akt = subscribeOverlays;
/** Z_ @2877xx —— 文档是否有焦点（原 Eoe=() => document.hasFocus()） */
const Z_ = documentHasFocus;
/** SR @287787 —— 是否存在叠加层/对话框（顶层层或焦点所在 dialog） */
const SR = hasOverlayOrDialog;
/** _se @5209575 —— 聚焦容器内首个单选/复选控件（返回是否成功） */
const _se = ((root: HTMLElement, focus: (el: HTMLElement) => void = (el) => el.focus()): boolean => {
  const control = root.querySelector('[role="radio"], [role="checkbox"]') as HTMLElement | null;
  if (!control) return false;
  focus(control);
  return document.activeElement === control;
}) as (root: HTMLElement, focus?: (el: HTMLElement) => void) => boolean;
/** _0 @287778 —— ReactDOM.flushSync（RV）：同步提交状态更新后再读焦点/布局 */
const _0 = ((fn: () => void) => {
  flushSync(fn);
}) as unknown as (fn: () => void) => void;
/** tNt @5577493 —— plan 模式的「切回 default」建议（原版 Object.freeze 且带 mode） */
const tNt = Object.freeze({ type: "setMode", mode: "default", destination: "session" });

/* ------------------------------------------------------------------ */
/* 类型                                                                 */
/* ------------------------------------------------------------------ */

export interface PermissionSuggestion {
  type: string;
  destination?: string;
  mode?: string;
  [k: string]: unknown;
}

export interface PermissionRequest {
  id: string;
  channelId: string;
  toolName: string;
  inputs?: Record<string, unknown>;
  suggestions?: PermissionSuggestion[];
  suppressAlwaysAllowRule?: boolean;
  defaultToNo?: boolean;
  diffToken?: string;
  inputs_mut?: unknown;
  accept: (inputs?: unknown, suggestions?: PermissionSuggestion[]) => void;
  reject: (message: string, withoutReason: boolean) => void;
  onResolved: (cb: (result: { behavior: string }) => void) => void;
  [k: string]: unknown;
}

export interface PermissionCardProps {
  request: PermissionRequest;
  context: HostContext & {
    getPlanComments: (channelId: string) => Array<{ id: string; selectedText: string; comment: string }>;
    removePlanComment: (channelId: string, id: string) => void;
    acceptDiff?: (channelId: string, path: string, token?: string) => Promise<boolean>;
    safeFocus: (el: HTMLElement | null) => void;
  };
  autoModeAvailable: boolean;
  onPermissionModeChange: (mode: string, persist: boolean) => Promise<string | void>;
  folded: boolean;
  onFoldedChange: (folded: boolean) => void;
  onAnswered: () => void;
  onLogEvent: (name: string, data?: Record<string, unknown>) => void;
}

/* ------------------------------------------------------------------ */
/* lNt @287535 —— 权限卡主体                                             */
/* ------------------------------------------------------------------ */

export function PermissionCard({
  request: e,
  context: t,
  autoModeAvailable: n,
  onPermissionModeChange: i,
  folded: o,
  onFoldedChange: r,
  onAnswered: s,
  onLogEvent: a,
}: PermissionCardProps): ReactNode {
  // 原体 lNt @287535-288005 全程无 Dt()/useSignals 调用(审计 1f:还原版多出的订阅已删)
  const isPlanMode = e.toolName === Vk; // l
  const defaultDest = n ? "auto" : "acceptEdits"; // c
  const hasSuggestions = isPlanMode || (!e.suppressAlwaysAllowRule && !!e.suggestions && e.suggestions.length > 0); // d
  const isAskUser = e.toolName === sc; // u
  const hasPlanComments = isPlanMode && t.getPlanComments(e.channelId).length > 0; // h
  const buttonCount = hasSuggestions ? 2 : 1; // p
  const defaultToNo = e.defaultToNo && !isAskUser && !hasPlanComments; // f
  const initialFocus = defaultToNo ? buttonCount : 0; // g
  const [editedInputs, setEditedInputs] = useState<unknown>(null); // [y,b]
  const [rejectReason, setRejectReason] = useState(""); // [_,x]
  const [resolving, setResolving] = useState(true); // [w,C]
  const [focusedIndex, setFocusedIndex] = useState(initialFocus); // [S,E]
  const [destination, setDestinationState] = useState(
    Xae_d() ?? zAn(e.suggestions) ?? "session",
  ); // [I,L]
  const setDestination = (dest: string) => {
    Qae(dest);
    setDestinationState(dest);
  };
  const ariaId = useId(); // D
  const resolvedRef = useRef(false); // V
  useEffect(() => {
    resolvedRef.current = false;
    e.onResolved(() => {
      resolvedRef.current = true;
    });
  }, [e]);
  const yesRef = useRef<HTMLButtonElement>(null); // q
  const alwaysRef = useRef<HTMLButtonElement>(null); // F
  const noRef = useRef<HTMLButtonElement>(null); // z
  const rejectInputRef = useRef<HTMLTextAreaElement>(null); // oe
  const containerRef = useRef<HTMLDivElement>(null); // pe
  const contentRef = useRef<HTMLDivElement>(null); // te
  const foldButtonRef = useRef<HTMLElement>(null); // X
  const skipFocusRef = useRef(false); // O
  const [inertActive, setInertActive] = useState(false); // [Q,de]
  const wasInertRef = useRef(false); // U
  const savedFocusRef = useRef<HTMLElement | null>(null); // We
  // inert 切换（弹层冻结卡片）
  useLayoutEffect(() => {
    containerRef.current?.toggleAttribute("inert", inertActive);
  }, [inertActive]);
  useLayoutEffect(() => {
    const update = () => {
      const hasOverlay = Aoe() !== undefined;
      if (hasOverlay) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && (containerRef.current?.contains(active) ?? false)) {
          savedFocusRef.current = active;
        }
        containerRef.current?.setAttribute("inert", "");
        setResolving(true);
        wasInertRef.current = true;
      }
      setInertActive(hasOverlay);
    };
    update();
    return Akt(update);
  }, []);
  // Yes+建议 可用性（AskUserQuestion 需全部问题已答）
  const suggestionsUsable = Boolean(hasSuggestions) && !isPlanMode && oNt(e.suggestions); // Ue
  const askUserComplete = useMemo(() => {
    if (!isAskUser) return true;
    const inputs = (editedInputs || e.inputs) as { questions?: unknown[]; answers?: Record<string, string> } | null;
    if (!inputs?.questions || !inputs?.answers) return false;
    return inputs.questions.every((q) => {
      const answer = inputs.answers?.[(q as { question: string }).question];
      return answer && answer.trim().length > 0;
    });
  }, [e.inputs, editedInputs, isAskUser]); // Be
  const isFileEdit = () => {
    // tt @287627：Edit/Write 且非全编辑器且有 diff → 文件路径
    if (e.toolName !== n8 && e.toolName !== i8) return;
    if (window.IS_FULL_EDITOR || !t.acceptDiff || editedInputs !== null) return;
    const filePath = e.inputs?.file_path;
    return typeof filePath === "string" ? filePath : undefined;
  };
  // Yes（De @287641）
  const handleAccept = async () => {
    s();
    if (isPlanMode) {
      const result = await i(defaultDest, true);
      if (defaultDest === "auto" && result === "refused") await i("acceptEdits", true);
      const comments = t.getPlanComments(e.channelId);
      if (comments.length > 0) {
        const feedback = comments
          .map((c) => `[Re: "${c.selectedText}"] ${c.comment}`)
          .join("\n");
        e.accept({ ...(editedInputs || e.inputs), userFeedback: feedback, userComments: comments });
        return;
      }
    }
    const filePath = isFileEdit();
    if (filePath !== undefined) {
      await fTe({
        acceptDiff: (path) =>
          t.acceptDiff?.(e.channelId, path, e.diffToken) ?? Promise.resolve(false),
        filePath,
        isResolved: () => resolvedRef.current,
        acceptFallback: () => e.accept(editedInputs || e.inputs),
      });
      return;
    }
    e.accept(editedInputs || e.inputs);
  };
  // Yes + 建议（at @287653）
  const handleAcceptWithSuggestions = async () => {
    s();
    const suggestions = ((isPlanMode ? [tNt] : e.suggestions ?? []) as PermissionSuggestion[]).map((we) => ({
      ...we,
      destination: we.type === "setMode" ? we.destination : destination,
    } as PermissionSuggestion));
    const setModeSuggestion = suggestions.find(
      (we) => we.type === "setMode" && we.destination === "session",
    );
    const hasDiff = isFileEdit() !== undefined;
    // 原体 @287662:pi = tt() !== void 0,setMode 切换以 !pi(hasDiff)门控——
    // 有 diff 时不立即切,resolve(allow) 后由下方 onResolved 回调切
    if (setModeSuggestion && setModeSuggestion.type === "setMode" && !hasDiff) {
      await i((setModeSuggestion.mode as string)!, false);
    }
    const inputs = editedInputs || e.inputs;
    if (isPlanMode) {
      const comments = t.getPlanComments(e.channelId);
      if (comments.length > 0) {
        const feedback = comments
          .map((c) => `[Re: "${c.selectedText}"] ${c.comment}`)
          .join("\n");
        e.accept({ ...inputs, userFeedback: feedback, userComments: comments }, suggestions);
        return;
      }
    }
    const filePath = isFileEdit();
    if (filePath !== undefined) {
      (e as { diffAcceptSuggestions?: unknown }).diffAcceptSuggestions = suggestions;
      if (setModeSuggestion && setModeSuggestion.type === "setMode") {
        let announced = false;
        e.onResolved((result) => {
          if (announced) return;
          announced = true;
          if (result.behavior === "allow") i((setModeSuggestion.mode as string)!, false);
        });
      }
      await fTe({
        acceptDiff: (path) =>
          t.acceptDiff?.(e.channelId, path, e.diffToken) ?? Promise.resolve(false),
        filePath,
        isResolved: () => resolvedRef.current,
        acceptFallback: () => e.accept(inputs, suggestions),
      });
      return;
    }
    e.accept(inputs, suggestions);
  };
  // No（je @287690）
  const handleReject = () => {
    s();
    const reason = rejectReason.trim();
    const planComments = isPlanMode ? t.getPlanComments(e.channelId) : [];
    let message: string;
    if (planComments.length > 0) {
      const feedback = planComments
        .map((c) => `[Re: "${c.selectedText}"] ${c.comment}`)
        .join("\n");
      message = reason
        ? `${H5} ${reason}\n\nComments on the plan:\n${feedback}`
        : `${VEe}\n\nComments on the plan:\n${feedback}`;
      for (const c of planComments) t.removePlanComment(e.channelId, c.id);
    } else {
      message = reason ? `${H5} ${reason}` : isPlanMode ? VEe : Kw;
    }
    e.reject(message, !reason && planComments.length === 0);
  };
  // 焦点循环目标（mt @287711）
  const focusTargets = useMemo(() => {
    const refs: Array<React.RefObject<HTMLElement | null>> = [];
    if (!hasPlanComments) {
      refs.push(yesRef);
      if (hasSuggestions) refs.push(alwaysRef);
    }
    if (!isAskUser) refs.push(noRef, rejectInputRef);
    return refs;
  }, [hasSuggestions, isAskUser, hasPlanComments]);
  const cycleFocus = (dir: number) => {
    const active = document.activeElement;
    const idx = focusTargets.findIndex((ref) => ref.current === active);
    const next = idx === -1 ? 0 : (idx + dir + focusTargets.length) % focusTargets.length;
    const target = focusTargets[next]!.current;
    if (target) {
      setFocusedIndex(next);
      t.safeFocus(target);
    }
  }; // wt @287718
  // 键盘处理（Ot @287724）
  const handleKeyDown = async (event: React.KeyboardEvent) => {
    const route = nNt({
      key: event.key,
      repeat: event.repeat,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      folded: o,
      inTextField: L0(event.target),
      onOwnButton:
        event.target === foldButtonRef.current ||
        (event.target instanceof HTMLButtonElement && (contentRef.current?.contains(event.target) ?? false)),
    });
    if (route === "claim") {
      event.preventDefault();
      return;
    }
    if (route === "leave") return;
    if ((event.target instanceof Node) && contentRef.current?.contains(event.target) && !isAskUser) return;
    const rejectFocused = document.activeElement === rejectInputRef.current;
    const actions: Array<() => void> = [];
    if (!hasPlanComments) {
      actions.push(handleAccept);
      if (hasSuggestions) actions.push(handleAcceptWithSuggestions);
    }
    if (!isAskUser) {
      actions.push(handleReject);
      actions.push(() => {
        if (noRef.current) {
          setFocusedIndex(focusTargets.length - 1);
          t.safeFocus(noRef.current);
        }
      });
    }
    const shortcuts: Record<string, () => void> = {};
    for (const [idx, action] of actions.entries()) shortcuts[(idx + 1).toString()] = action;
    if (!rejectFocused && !resolving && !defaultToNo && shortcuts[event.key]) {
      if (event.key === "1" && !askUserComplete) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      shortcuts[event.key]!();
      return;
    }
    if (event.key === "Enter" && !resolving && !rejectFocused && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      const focused = focusTargets.find((ref) => ref.current === document.activeElement) ?? focusTargets[focusedIndex];
      if (focused === yesRef && askUserComplete) handleAccept();
      else if (focused === alwaysRef) handleAcceptWithSuggestions();
      else if (focused === noRef) handleReject();
    } else if (event.key === "Escape" && !resolving && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      handleReject();
    } else if (
      (event.key === "ArrowRight" || event.key === "ArrowLeft") &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      suggestionsUsable &&
      document.activeElement === alwaysRef.current
    ) {
      event.preventDefault();
      if (!event.repeat) {
        const next = mTe(destination, event.key === "ArrowRight" ? 1 : -1);
        setDestination(next);
        _g(XW[next] ?? "");
      }
    } else if (event.key === "ArrowDown") {
      if (rejectFocused && rejectReason.includes("\n")) return;
      event.preventDefault();
      cycleFocus(1);
    } else if (event.key === "ArrowUp") {
      if (rejectFocused && rejectReason.includes("\n")) return;
      event.preventDefault();
      cycleFocus(-1);
    }
  };
  // 拒绝理由输入键盘（Cn @287770）
  const handleRejectKeyDown = async (event: React.KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey) {
      if (event.nativeEvent.isComposing) return;
      event.preventDefault();
      if (!resolving) handleReject();
    } else if (event.key === "Escape" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      if (!resolving) handleReject();
    }
  };
  // 延迟聚焦（@287778）
  useEffect(() => {
    if (inertActive) return;
    if (o) {
      if (!wasInertRef.current) return;
      const timer = setTimeout(() => {
        const saved = savedFocusRef.current;
        wasInertRef.current = false;
        savedFocusRef.current = null;
        if (saved?.isConnected && document.activeElement === document.body && Z_()) t.safeFocus(saved);
      }, 500);
      return () => clearTimeout(timer);
    }
    const hasOverlay = Z_();
    const timer = setTimeout(async () => {
      _0(() => {
        setResolving(false);
      });
      const wasInert = wasInertRef.current;
      wasInertRef.current = false;
      const saved = savedFocusRef.current;
      savedFocusRef.current = null;
      if (skipFocusRef.current) {
        skipFocusRef.current = false;
        return;
      }
      if (L0(document.activeElement)) return;
      if (SR()) return;
      if (wasInert && document.activeElement !== null && document.activeElement !== document.body) return;
      if (wasInert && Z_()) {
        if (saved?.isConnected) {
          t.safeFocus(saved);
          if (document.activeElement === saved) return;
        }
        if (isAskUser && containerRef.current && _se(containerRef.current, (el) => t.safeFocus(el))) return;
      }
      const isFileEditTool = e.toolName === n8 || e.toolName === i8;
      const target = defaultToNo ? noRef.current : yesRef.current;
      if (target && document.hasFocus()) {
        setFocusedIndex(initialFocus);
        t.safeFocus(target);
      } else if (containerRef.current && isFileEditTool && hasOverlay) {
        t.safeFocus(containerRef.current);
      }
    }, 500);
    return () => {
      clearTimeout(timer);
      skipFocusRef.current = false;
    };
  }, [e.toolName, t, o, inertActive, defaultToNo, initialFocus]);
  // 容器 focus（si @287800）：折叠态回折叠按钮，否则回当前焦点目标
  const handleContainerFocus = (event: React.FocusEvent) => {
    if (event.target === event.currentTarget && o) {
      const foldBtn = foldButtonRef.current;
      if (foldBtn) {
        (event.currentTarget as HTMLElement).blur();
        t.safeFocus(foldBtn);
      }
      return;
    }
    if (event.target === event.currentTarget && focusTargets[focusedIndex].current) {
      (event.currentTarget as HTMLElement).blur();
      const target = focusTargets[focusedIndex].current;
      if (target) t.safeFocus(target);
      // 原体 @287876-287880:u && document.activeElement !== Tn && !Re.currentTarget.contains(Re.relatedTarget)
      // ——三条件 AND(此前误写成 `(A&&B&&C) || D`,relatedTarget 在容器外即抢焦点)
      if (isAskUser && document.activeElement !== target && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
        _se(event.currentTarget as HTMLElement, (el) => t.safeFocus(el));
      }
    }
  };
  // focusin 同步 focusedIndex（@287815）
  useEffect(() => {
    const sync = () => {
      const active = document.activeElement;
      const idx = focusTargets.findIndex((ref) => ref.current === active);
      if (idx !== -1) setFocusedIndex(idx);
    };
    const container = containerRef.current;
    if (container) {
      container.addEventListener("focusin", sync);
      return () => container.removeEventListener("focusin", sync);
    }
  }, [focusTargets]);
  // 折叠配置（$n @287823）
  const fold = {
    folded: o,
    onToggle: () => {
      const next = !o;
      if (!next) {
        setResolving(true);
        skipFocusRef.current = true;
      }
      r(next);
      if (next) {
        setTimeout(() => {
          if (foldButtonRef.current) t.safeFocus(foldButtonRef.current);
        }, 0);
      }
    },
  };
  // 按钮文案（ji/io @287833）
  let yesLabel = "Yes";
  if (isPlanMode) yesLabel = defaultDest === "auto" ? "Yes, and use auto mode" : "Yes, and auto-accept";
  else if (isAskUser) yesLabel = "Submit answers";
  let noLabel = "No";
  if (isPlanMode) noLabel = hasPlanComments ? "Send feedback and keep planning" : "No, keep planning";

  return (
    <div
      ref={containerRef}
      className={`${ui.permissionRequestContainer} ${o ? ui.folded : ""}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onFocus={handleContainerFocus}
      data-focused-index={focusedIndex}
    >
      <div className={ui.permissionRequestContainerBackground} />
      {!isAskUser && (
        <div className={ui.foldButton}>
          <Mse ref={foldButtonRef as never} fold={fold} />
        </div>
      )}
      <div
        className={`${ui.permissionRequestContent} ${isAskUser ? "" : ui.foldsToTitle}`}
        ref={contentRef}
      >
        {/* 原体 @287927:HAn(t, e, b, {…}) 第三参传 [y,b]=B(null) 的 setState b
            (值 y 另行消费于 Be/tt/De/at);@288006 原样透传给 permissionRequest
            第三参,@267588 语义=onInputChange(渲染器按函数回写) */}
        {HAn(t, e, setEditedInputs, {
          onClose: handleReject,
          channelId: e.channelId,
          logEvent: a,
          fold,
          foldButtonRef: foldButtonRef as never,
        })}
      </div>
      <div className={ui.buttonContainer}>
        {/* [1] Yes */}
        {!hasPlanComments && (
          <button
            ref={yesRef as never}
            className={`${ui.button} ${uiPrimary}`}
            onClick={handleAccept}
            disabled={resolving || !askUserComplete}
          >
            {!defaultToNo && <span className={ui.shortcutNum}>1</span>}
            {" "}
            {yesLabel}
          </button>
        )}
        {/* [2] Yes + 建议 */}
        {hasSuggestions && !hasPlanComments && (
          <button
            ref={alwaysRef as never}
            className={`${ui.button}`}
            onClick={handleAcceptWithSuggestions}
            disabled={resolving}
            aria-describedby={suggestionsUsable ? ariaId : undefined}
          >
            {!defaultToNo && <span className={ui.shortcutNum}>2</span>}
            {" "}
            {isPlanMode
              ? "Yes, and manually approve edits"
              : (
                <UAn
                  suggestions={e.suggestions}
                  destination={destination}
                  onDestinationChange={setDestination}
                />
              )}
          </button>
        )}
        {/* [3] No + 拒绝理由 */}
        {!isAskUser && (
          <Fragment>
            <button
              ref={noRef as never}
              className={`${ui.button} ${hasPlanComments ? uiPrimary : ""}`}
              onClick={handleReject}
              disabled={resolving}
            >
              {!defaultToNo && (
                <span className={ui.shortcutNum}>{hasPlanComments ? "1" : hasSuggestions ? "3" : "2"}</span>
              )}
              {" "}
              {noLabel}
            </button>
            <JH
              ref={rejectInputRef as never}
              className={ui.rejectMessageInput}
              placeholder="Tell Claude what to do instead"
              value={rejectReason}
              onChange={(v: string) => setRejectReason(v)}
              onKeyDown={handleRejectKeyDown}
            />
          </Fragment>
        )}
      </div>
      <div className={ui.keyboardHints}>Esc to cancel</div>
      {suggestionsUsable && (
        <span id={ariaId} className={q1.visuallyHidden}>
          {iNt}
        </span>
      )}
    </div>
  );
}

// oNt @287491 已还原（PermissionCardParts 导出）
