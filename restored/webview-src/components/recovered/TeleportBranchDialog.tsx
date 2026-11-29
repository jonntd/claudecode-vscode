/**
 * TeleportBranchDialog —— teleport 分支选择对话框(1:1 转写)。
 *
 * 原版符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   WFt @308342-308678 —— 本组件主体(337 行大件)。
 *   WA @308737-308740 —— 分支名 <code> 徽标(依赖清单标 [] 但 WFt 代码确需它,
 *     全文仅 WFt 一处使用;按并行转写规则一并转写并导出,见 BranchPill,
 *     集成时去重)。
 *   OFn @308687-308736 —— 轨道字符加载动画(依赖清单标 [] 但 WFt 代码确需它,
 *     仅 WFt 一处使用;按并行转写规则一并转写并导出,见 OrbSpinner,集成时去重)。
 *   BFt/Rle/zFt/DFn/NFn/HFt/MFn/PFn @308679-308686 —— OFn 的 8 个常量。
 *   Kr @308319-308341 —— 本组件样式模块(5FHdxw);已还原为 webview-src/styles.ts:426
 *     的 styles5FHdxw,21 个键与哈希逐字一致,直接 import,不再内联。
 *   Pb @273166-273184 —— 对话框单选项按钮;已转写为 recovered/RepoMismatchDialog.tsx
 *     的 OptionButton(Pb 全文 9 处使用,其中 6 处在 WFt 内:308492/308501/308508/
 *     308586/308626/308665),直接 import。
 *   _5 @255632 —— 焦点陷阱 hook,真身在 webview-src/overlay.ts(useFocusTrap,
 *     overlay.ts:159);WFt 只传 ref 单参,initialFocus 缺省。
 *   B/G/Z/ut = useState/useRef/useEffect/useCallback(index.pretty.js:181/178/160/153)。
 *   me = React.Fragment(Yxn = Symbol.for("react.fragment") @254955),转写为 <></>。
 *   m/k = react-jsx automatic runtime 的 jsx/jsxs(本包二者同为 kkt),转写为 JSX 字面。
 *   Ae() @308741 = React 模块 init 样板(全文 199 处),非组件语义,不转写。
 *
 * 原版引用点:309439 m(WFt, { branch: y.branch, showSkipOption: y.showSkipOption,
 *   onClose: (de) => {...}, onCheckout: () => e.checkoutBranch(y.branch),
 *   onCheckGitStatus: () => e.checkGitStatus() }) —— teleport 拉起会话时分支不一致
 *   挂出;onClose 结果串 WFn(de,...) @308847(recovered/handleTeleportBranchClose.tsx)。
 *
 * 原版宿主侧 git 状态面(extension.js async checkGitStatus):
 *   couldNotCheck:true(+可选 reason:workspaceGitRefusal 文案)| false 时必带
 *   isClean + changedFiles(git status --porcelain -uno 逐行)。据此钉为判别联合,
 *   与宿主构造逐字对应;WFt 只读 couldNotCheck/reason/isClean/changedFiles。
 *
 * 逐字对齐说明:
 *   - onClose 五种结果串 "checked_out"|"skipped"|"cancelled"|"could_not_check"|"failed",
 *     类型复用 recovered/handleTeleportBranchClose.tsx 的 TeleportBranchCheckoutResult。
 *   - phase 七态:checking_status/clean/dirty/could_not_check/checking_out/success/error。
 *   - 键盘分支顺序原样保留:Escape(error→failed 否则 cancelled,均 preventDefault)
 *     → "焦点在对话框内 BUTTON 上的 Enter 守卫(直接 return,不消费事件)"
 *     → 按.phase switch:clean 里 "2 且 showSkipOption"=skip、String(V)=cancel
 *       (V = showSkipOption?"3":"2",原版写 String(V),字面保留)、方向键在 1..V
 *       循环(ArrowUp 越界回 V 用的是 V 原字符串)、Enter 按选中项分派;
 *       dirty/could_not_check/error 里 "1 或 Enter" 分派对应结果。
 *   - window keydown 依赖数组 [r, p, x, C, S, E, I] 七项顺序原样。
 *   - 成功收尾:w = G(t) 于每次渲染同步 w.current = t;effect 仅在 r==="success"
 *     时 t("checked_out")(await n() 成功后置 success,由 effect 收尾)。
 *   - 遮罩点击:!busy 时 error→I() 否则 S()(busy = checking_status|checking_out);
 *     对话框内点击 stopPropagation;r==="success" 时点遮罩会走 cancelled
 *     (原版字面行为,不"顺手修好")。
 *   - porcelain 行解析:状态位 substring(0,2).trim() 空→"?",文件名 substring(3);
 *     列表最多显示 8 行,超出 "and N more";key 为整行。
 *   - 数字键徽标(optionKey)与 data-option-key 由 OptionButton 提供;
 *     选中态聚焦迁移逻辑与 sLt 同款(selectAndFocus)。
 *   - 样式类名全部经 Kr(= styles5FHdxw)取用,含 OFn 的 orb/orbDot/orbChar。
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { styles5FHdxw } from "../../styles";
import { useFocusTrap } from "../../overlay";
import {
  OptionButton,
} from "./RepoMismatchDialog";
import type { TeleportBranchCheckoutResult } from "./handleTeleportBranchClose";

/** 原 Kr @308319(5FHdxw)—— 真身 webview-src/styles.ts:426 styles5FHdxw */
const Kr = styles5FHdxw;
/** 原 _5 @255632 —— 真身 webview-src/overlay.ts useFocusTrap */
const _5 = useFocusTrap;

/** 原 OFn 常量 @308679-308686,值逐字对齐 */
const ORB_CHAR_CYCLE = ["·", "✢", "✳", "✶", "✻", "✽", "✻", "✶", "✳", "✢"]; // 原 BFt
const ORB_DOT_COUNT = 8; // 原 Rle
const ORB_RADIUS = 28; // 原 zFt
const ORB_SIZE = 64; // 原 DFn
const ORB_CHAR_INTERVAL_MS = 120; // 原 NFn
const ORB_CYCLE_MS = 3000; // 原 HFt
const ORB_MIN_OPACITY = 0.15; // 原 MFn
const ORB_OPACITY_SPAN = 0.65; // 原 PFn

/** 对话框 phase 七态(原 r 的全部赋值字面量) */
export type TeleportDialogPhase =
  | "checking_status"
  | "clean"
  | "dirty"
  | "could_not_check"
  | "checking_out"
  | "success"
  | "error";

/**
 * git 状态查询结果(原宿主 checkGitStatus 的响应体;判别联合与
 * extension.js 的两处构造逐字对应:couldNotCheck:true 时 reason 可缺省
 * [git 失败/异常分支],false 时必带 isClean+changedFiles)。
 */
export type TeleportGitStatusResult =
  | { couldNotCheck: true; reason?: string }
  | { couldNotCheck: false; isClean: boolean; changedFiles: string[] };

export interface TeleportBranchDialogProps {
  /** 目标分支名(原 e) */
  branch: string;
  /** 关闭回调,结果串五种(原 t);宿主侧由 WFn 消费 */
  onClose: (result: TeleportBranchCheckoutResult) => void;
  /** 执行 checkout(原 n;await n() 成功置 success,失败置 error) */
  onCheckout: () => Promise<void>;
  /** 查询 git 状态(原 i;挂载时经 ref 调一次) */
  onCheckGitStatus: () => Promise<TeleportGitStatusResult>;
  /** 是否提供"跳过 checkout"选项(原 o,缺省 true) */
  showSkipOption?: boolean;
}

// 与 recovered/BranchPill.tsx 可能重复,集成时去重
/** 原 WA @308737-308740 —— 分支名 <code> 徽标(Kr.branchPill) */
export function BranchPill({ name }: { name: string }): ReactElement {
  return <code className={Kr.branchPill}>{name}</code>;
}

// 与 recovered/OrbSpinner.tsx 可能重复,集成时去重
/** 原 OFn @308687-308736 —— 轨道字符加载动画(8 点环转 + 字符轮播) */
export function OrbSpinner(): ReactElement {
  const [angleMilli, setAngleMilli] = useState(0); // 原 [e, t] = B(0)
  const [charIndex, setCharIndex] = useState(0); // 原 [n, i] = B(0)
  const rafRef = useRef<number | undefined>(undefined); // 原 o = G(void 0)

  // 字符轮播:每 ORB_CHAR_INTERVAL_MS 前进一格,对 ORB_CHAR_CYCLE.length 取模
  useEffect(() => {
    const timer = setInterval(
      () => setCharIndex((prev) => (prev + 1) % ORB_CHAR_CYCLE.length),
      ORB_CHAR_INTERVAL_MS,
    );
    return () => clearInterval(timer);
  }, []);

  // 转角:performance.now() 对 ORB_CYCLE_MS 取模映射到 0..2π(毫弧度整型存储)
  useEffect(() => {
    function tick(): void {
      const angle =
        ((performance.now() % ORB_CYCLE_MS) / ORB_CYCLE_MS) * Math.PI * 2;
      setAngleMilli(Math.round(angle * 1000));
      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const angle = angleMilli / 1000; // 原 r = e / 1000
  return (
    <div className={Kr.orb}>
      {Array.from({ length: ORB_DOT_COUNT }).map((_unused, i) => {
        const theta = angle + (i / ORB_DOT_COUNT) * Math.PI * 2; // 原 l
        const x = Math.cos(theta) * ORB_RADIUS; // 原 c
        const y = Math.sin(theta) * ORB_RADIUS; // 原 d
        const opacity = ORB_MIN_OPACITY + (i / ORB_DOT_COUNT) * ORB_OPACITY_SPAN; // 原 u
        const size = 2 + (i / ORB_DOT_COUNT) * 2.5; // 原 h
        const center = ORB_SIZE / 2; // 原 p
        return (
          <div
            key={i}
            className={Kr.orbDot}
            style={{
              width: size,
              height: size,
              opacity: opacity,
              left: center + x - size / 2,
              top: center + y - size / 2,
            }}
          />
        );
      })}
      <span className={Kr.orbChar}>{ORB_CHAR_CYCLE[charIndex]}</span>
    </div>
  );
}

/**
 * 原 WFt @308342-308678 —— teleport 分支选择对话框。
 *
 * 状态机:挂载即查 git 状态(经 ref 调用,卸载置失效标记)→
 *   couldNotCheck → could_not_check(带可选 reason)
 *   isClean → clean(三选项:切换/可选跳过/取消)
 *   否则 → dirty(展示未提交文件,仅 Okay=skip)
 *   doCheckout:checking_out → 成功 success(effect 收尾 checked_out)/失败 error(带 git 输出)。
 */
export function TeleportBranchDialog({
  branch,
  onClose,
  onCheckout,
  onCheckGitStatus,
  showSkipOption = true,
}: TeleportBranchDialogProps): ReactElement {
  const [phase, setPhase] = useState<TeleportDialogPhase>("checking_status"); // 原 [r, s] = B("checking_status")
  const [checkoutError, setCheckoutError] = useState<string | undefined>(
    undefined,
  ); // 原 [a, l] = B()
  const [couldNotCheckReason, setCouldNotCheckReason] = useState<
    string | undefined
  >(undefined); // 原 [c, d] = B()
  const [changedFiles, setChangedFiles] = useState<string[]>([]); // 原 [u, h] = B([])
  const [selectedKey, setSelectedKey] = useState("1"); // 原 [p, f] = B("1")
  const dialogRef = useRef<HTMLDivElement | null>(null); // 原 g = G(null)
  const { trapTab } = _5(dialogRef); // 原 { trapTab: y } = _5(g)

  /** 原 b @308355-308360 —— 选中,且焦点在对话框内 BUTTON 上时移焦点到对应选项 */
  function selectAndFocus(key: string): void {
    setSelectedKey(key);
    const active = document.activeElement;
    if (active?.tagName === "BUTTON" && dialogRef.current?.contains(active))
      (dialogRef.current.querySelector(
        `[data-option-key="${key}"]`,
      ) as HTMLElement | null)?.focus();
  }

  // 原 Z(() => { f("1"); }, [r]) —— phase 变化即重置选中项
  useEffect(() => {
    setSelectedKey("1");
  }, [phase]);

  // 原 _ = G(i) —— 挂载 effect 只调一次,经 ref 拿最新回调
  const statusFnRef = useRef(onCheckGitStatus);
  useEffect(() => {
    let live = true; // 原 R
    statusFnRef
      .current()
      .then(
        (result) => {
          if (!live) return;
          if (result.couldNotCheck) {
            setCouldNotCheckReason(result.reason);
            setPhase("could_not_check");
          } else if (result.isClean) {
            setPhase("clean");
          } else {
            setChangedFiles(result.changedFiles);
            setPhase("dirty");
          }
        },
        () => {
          if (live) setPhase("could_not_check");
        },
      );
    return () => {
      live = false;
    };
  }, []);

  /** 原 x @308379-308388 —— checkout:checking_out → success | error(+git 输出) */
  const doCheckout = useCallback(async () => {
    setPhase("checking_out");
    setCheckoutError(undefined);
    try {
      await onCheckout();
      setPhase("success");
    } catch (err) {
      setPhase("error");
      setCheckoutError(err instanceof Error ? err.message : String(err));
    }
  }, [onCheckout]);

  // 原 w = G(t) —— 每次渲染同步,success 后由 effect 收尾
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (phase === "success") onCloseRef.current("checked_out");
  }, [phase]);

  /** 原 C —— 跳过(switch 分支面板改走 skip 分支) */
  const skip = useCallback(() => {
    onClose("skipped");
  }, [onClose]);
  /** 原 S —— 取消 */
  const cancel = useCallback(() => {
    onClose("cancelled");
  }, [onClose]);
  /** 原 E —— 无法检查状态时确认关闭 */
  const ackCouldNotCheck = useCallback(() => {
    onClose("could_not_check");
  }, [onClose]);
  /** 原 I —— checkout 失败确认关闭 */
  const ackFailed = useCallback(() => {
    onClose("failed");
  }, [onClose]);

  // 原 Z(..., [r, p, x, C, S, E, I]) —— window 级 keydown,七项依赖顺序原样
  useEffect(() => {
    function handleWindowKeydown(event: KeyboardEvent): void {
      // 原 R @308400-308462
      if (event.key === "Escape") {
        event.preventDefault();
        if (phase === "error") ackFailed();
        else cancel();
        return;
      }
      if (
        event.key === "Enter" &&
        document.activeElement?.tagName === "BUTTON" &&
        dialogRef.current?.contains(document.activeElement)
      )
        return;
      switch (phase) {
        case "clean": {
          const lastKey = showSkipOption ? "3" : "2"; // 原 V
          if (event.key === "1") {
            event.preventDefault();
            void doCheckout();
          } else if (event.key === "2" && showSkipOption) {
            event.preventDefault();
            skip();
          } else if (event.key === String(lastKey)) {
            // 原版字面 String(V)(V 本就是字符串)
            event.preventDefault();
            cancel();
          } else if (event.key === "ArrowDown") {
            event.preventDefault();
            const next = Number(selectedKey) + 1; // 原 q
            selectAndFocus(next > Number(lastKey) ? "1" : String(next));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            const next = Number(selectedKey) - 1; // 原 q
            selectAndFocus(next < 1 ? lastKey : String(next));
          } else if (event.key === "Enter") {
            event.preventDefault();
            if (selectedKey === "1") void doCheckout();
            else if (selectedKey === "2" && showSkipOption) skip();
            else cancel();
          }
          break;
        }
        case "dirty":
          if (event.key === "1" || event.key === "Enter") {
            event.preventDefault();
            skip();
          }
          break;
        case "could_not_check":
          if (event.key === "1" || event.key === "Enter") {
            event.preventDefault();
            ackCouldNotCheck();
          }
          break;
        case "error":
          if (event.key === "1" || event.key === "Enter") {
            event.preventDefault();
            ackFailed();
          }
          break;
      }
    }
    window.addEventListener("keydown", handleWindowKeydown);
    return () => window.removeEventListener("keydown", handleWindowKeydown);
  }, [phase, selectedKey, doCheckout, skip, cancel, ackCouldNotCheck, ackFailed]);

  const busy = phase === "checking_status" || phase === "checking_out"; // 原 L

  return (
    <div
      className={Kr.overlay}
      onClick={() => {
        if (!busy) {
          if (phase === "error") ackFailed();
          else cancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={Kr.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Switch branch"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={trapTab}
      >
        {phase === "clean" && (
          <>
            <h3 className={Kr.title}>
              Switch branch to <BranchPill name={branch} />?
            </h3>
            <p className={Kr.description}>
              This session was started on a different branch. Switch to continue with the original context.
            </p>
            <div className={Kr.options}>
              <OptionButton
                optionKey="1"
                label="Switch branch & continue"
                isSelected={selectedKey === "1"}
                isPrimary={true}
                onClick={() => void doCheckout()}
                onFocus={() => setSelectedKey("1")}
              />
              {showSkipOption && (
                <OptionButton
                  optionKey="2"
                  label="Continue without switching branch"
                  isSelected={selectedKey === "2"}
                  onClick={skip}
                  onFocus={() => setSelectedKey("2")}
                />
              )}
              <OptionButton
                optionKey={showSkipOption ? "3" : "2"}
                label="Cancel"
                isSelected={selectedKey === (showSkipOption ? "3" : "2")}
                onClick={cancel}
                onFocus={() => setSelectedKey(showSkipOption ? "3" : "2")}
              />
            </div>
          </>
        )}
        {busy && (
          <div className={Kr.progressState}>
            <OrbSpinner />
            <p className={Kr.progressText}>
              {phase === "checking_status" && "Checking working directory"}
              {phase === "checking_out" && (
                <>
                  Switching to <BranchPill name={branch} />
                </>
              )}
            </p>
            {phase === "checking_out" && (
              <p className={Kr.progressSubtext}>git checkout {branch}</p>
            )}
          </div>
        )}
        {phase === "dirty" && (
          <>
            <div className={Kr.warningIcon}>⚠</div>
            <h3 className={Kr.title}>Can’t switch branches</h3>
            <p className={Kr.description}>
              You have uncommitted changes. Commit or stash your changes before switching to <BranchPill name={branch} />.
            </p>
            {changedFiles.length > 0 && (
              <div className={Kr.fileList}>
                {changedFiles.slice(0, 8).map((line) => {
                  // 原 D/V:状态位空→"?",文件名从第 3 字符起
                  const status = line.substring(0, 2).trim() || "?";
                  const file = line.substring(3);
                  return (
                    <div className={Kr.changedFile} key={line}>
                      <span className={Kr.fileStatus}>{status}</span>
                      <span className={Kr.fileName}>{file}</span>
                    </div>
                  );
                })}
                {changedFiles.length > 8 && (
                  <div className={Kr.moreFiles}>
                    and {changedFiles.length - 8} more
                  </div>
                )}
              </div>
            )}
            <div className={Kr.options}>
              <OptionButton
                optionKey="1"
                label="Okay"
                isSelected={true}
                isPrimary={true}
                onClick={skip}
              />
            </div>
          </>
        )}
        {phase === "could_not_check" && (
          <>
            <div className={Kr.warningIcon}>⚠</div>
            <h3 className={Kr.title}>Can’t switch branches</h3>
            {couldNotCheckReason ? (
              <p className={Kr.description}>
                Couldn’t switch to <BranchPill name={branch} />.{" "}
                {couldNotCheckReason} To try again, choose Okay, then click Checkout on the “Branch checkout skipped” line.
              </p>
            ) : (
              <p className={Kr.description}>
                Couldn’t check this folder for uncommitted changes before switching to <BranchPill name={branch} />.
              </p>
            )}
            <div className={Kr.options}>
              <OptionButton
                optionKey="1"
                label="Okay"
                isSelected={true}
                isPrimary={true}
                onClick={ackCouldNotCheck}
              />
            </div>
          </>
        )}
        {phase === "error" && (
          <>
            <div className={Kr.warningIcon}>⚠</div>
            <h3 className={Kr.title}>Branch switch failed</h3>
            <p className={Kr.description}>
              Could not switch to <BranchPill name={branch} />. The branch may have been deleted or has conflicts.
            </p>
            {checkoutError && (
              <div className={Kr.gitOutput}>
                <div className={Kr.gitOutputLabel}>git output</div>
                <div className={Kr.gitOutputText}>{checkoutError}</div>
              </div>
            )}
            <div className={Kr.options}>
              <OptionButton
                optionKey="1"
                label="Okay"
                isSelected={true}
                isPrimary={true}
                onClick={ackFailed}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
