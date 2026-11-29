/**
 * DPt —— review 上行横幅(评分/好评引导,1:1 转写)。
 *
 * 原版符号(压缩名,行号为 webview/index.pretty.js):
 *   DPt @295543-295816 —— 函数头。注意:placeholders.tsx:4120 的注释锚 "@295510"
 *   有偏,`grep -n "^function DPt"` 实际落在 295543(295510 前后是 ZMn/RPt/APt 块)。
 *
 * 用途:composer 上方的上行横幅,五态状态机(useState "rating" 起步):
 *   - rating:1-5 星打分(XMn 星钮,hover 高亮)。点 5 星 → ask;点 1-4 星 → feedback。
 *   - ask:"Can I ask for a favor?" — "What? No!" → dismiss(step "favor-no");
 *     "Sure!" → review。
 *   - review:按 context.marketplaceType 提示去 OpenVSX/VS Code marketplace 写评价,
 *     "Write review"(c7e 箭头图标)→ openURL 评审页 → thanks。
 *   - feedback:"How can I do better?" — "Give feedback" → session.openFeedbackDialog
 *     ("review_banner",…),其 onSent 回调 → thanks。
 *   - thanks(默认分支):❤(p7e)致谢,"Close" → dismiss。
 *   - rating 分支右上 QMn 关闭钮;其余分支无关闭钮(原版字面结构)。
 *   - 每次切态(第二个 useEffect,依赖 [mode])先置 transitioning=true,
 *     500ms 后复原;期间渲染 rr.transitionOverlay 遮罩。计时器在 effect cleanup 清除。
 *
 * 埋点(原字面量,经 session.logEvent):review_upsell_shown / review_upsell_stars_selected /
 *   review_upsell_favor_no / review_upsell_give_feedback / review_upsell_write_review /
 *   review_upsell_dismissed。
 *
 * 调用点:@297179  m(DPt, { context, session, otherPopupsVisible })
 *   (placeholders.tsx:5514 已按此接回;otherPopupsVisible=true 时原版直接 return)。
 *
 * 依赖映射:
 *   hooks:B @181 = useState,G @178 = useRef,Z @160 = useEffect;
 *     Vt @146 = React.forwardRef;Ke = createElement;k/m = jsx 工厂
 *     (react-jsx automatic runtime,与原版两参调用等价)。
 *   rr @295528-295542 → ../../styles 的 rateDialog(13 键 key 顺序/值机械比对全等)。
 *   Lg @281286-281302 → ../EmptyState 的 MascotLogo(该文件注释即标 "Lg @281266";
 *     path d 1620 字符与 PluginsDialog.OfficialBadge 三方机械比对全等)。
 *   ZMn @295501-295507 / RPt @295508-295510 / APt @295511-295527 /
 *     XMn @295817-295835 / QMn @295847-295860 / c7e @255115(=swn=Vt(rwn) @255089)/
 *     p7e @255316(=ywn=Vt(_wn) @255290)—— 在 bundle 内均仅被 DPt 引用,
 *     内联转写并 export(与其他 recovered 文件可能重复,集成时去重)。
 *
 * 不确定点(如实标注,不发明):
 *   1. RPt() 原样返回常量对象 ZMn(全 0)—— 本构建即如此(统计埋点被编译为占位),
 *      按字面保留,未补"真实统计"语义。
 *   2. "Write review" 在 marketplaceType 非 "openvsx"/"vscode" 时,原版会以
 *      undefined 调 openURL(本文件类型如实收窄为 string | undefined);
 *      实际 getter @270076 有 `?? "vscode"` 兜底,运行时该路径不可达。
 *   3. mode / dismissStep 的字面量联合类型为转写推断(原版无类型),依据是
 *      函数体内全部赋值/比较字面量。
 *   JSX 要求组件名首字母大写,故以 WriteReviewIcon/HeartIcon 别名引用压缩名
 *   组件(c7e/p7e),React 元素类型不变。
 */

import { forwardRef, useEffect, useRef, useState, type ReactNode, type SVGProps } from "react";

// rr @295528-295542(哈希 _Vt7lOA)已逐字还原于 styles.ts 的 rateDialog,
// 机械比对(键序/值)全等 —— 直接 import,不再复制:
import { rateDialog as rr } from "../../styles";

// Lg @281286(47×38 像素风吉祥物,path d 1620 字符三方机械比对全等)已还原于
// EmptyState.tsx 的 MascotLogo —— 直接 import,不再复制:
import { MascotLogo as Lg } from "../EmptyState";

/* ------------------------------------------------------------------ */
/* 类型                                                                */
/* ------------------------------------------------------------------ */

/** 横幅五态 —— 由 DPt 函数体内 o() 的全部赋值/比较字面量推断(原 295552…295810) */
export type ReviewUpsellMode = "rating" | "ask" | "review" | "feedback" | "thanks";

/** dismiss(step) 已致谢分支写入的落点 —— 原 h() 的赋值字面量("feedback-given"/"review-written") */
export type ReviewUpsellDoneStep = "feedback-given" | "review-written";

/** dismiss(step) 的全部取值 —— 原 b()/w() 计算式与 u(h) 状态的并集 */
export type ReviewUpsellDismissStep =
  | ReviewUpsellDoneStep
  | "favor-no"
  | "x-dismissed"
  | "review-close"
  | "feedback-closed"
  | "thanks-closed";

/** RPt 返回的会话统计(原 ZMn @295501-295507 形状) */
export interface ReviewUpsellStats {
  totalSessions: number;
  recentSessions: number;
  editsAccepted: number;
  editsAutoAccepted: number;
  editsDeclined: number;
}

/** DPt 用到的 context 字段(原 e;结构化收窄,调用点实参为 Composer 宿主上下文) */
export interface ReviewUpsellBannerContext {
  /** 原版 getter @270076 默认 "vscode" */
  marketplaceType: string;
  dismissReviewUpsellBanner(options: {
    stars?: number;
    lastModified: number;
    step: ReviewUpsellDismissStep;
  }): void;
  /** 原版 "Write review" 分支可能传 undefined(见文件头不确定点 2) */
  openURL(url: string | undefined): void;
}

/** DPt 用到的 session 字段(原 t) */
export interface ReviewUpsellBannerSession {
  logEvent(name: string, data?: Record<string, unknown>): void;
  openFeedbackDialog(source: string, options: { onSent: () => void }): void;
}

export interface DPtProps {
  context: ReviewUpsellBannerContext;
  session: ReviewUpsellBannerSession;
  otherPopupsVisible: boolean;
}

/* ------------------------------------------------------------------ */
/* 内联依赖 1:ZMn / RPt @295495-295510                                 */
/* ------------------------------------------------------------------ */

/** 原 ZMn @295501-295507 —— 本构建为常量占位(全 0) */
const ZMn: ReviewUpsellStats = {
  totalSessions: 0,
  recentSessions: 0,
  editsAccepted: 0,
  editsAutoAccepted: 0,
  editsDeclined: 0,
};

/** 原 RPt @295508-295510 —— 原样返回常量 ZMn */
export function RPt(): ReviewUpsellStats {
  return ZMn;
}

/* ------------------------------------------------------------------ */
/* 内联依赖 2:APt @295511-295527(feedback 分支 32×26 像素风吉祥物)      */
/* ------------------------------------------------------------------ */

export interface APtProps {
  width?: number;
  height?: number;
}

/** 原 APt @295511-295527 —— viewBox 0 0 32 26,path/rect 原样 */
export function APt({ width = 32, height = 26 }: APtProps): ReactNode {
  return (
    <svg width={width} height={height} viewBox="0 0 32 26" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M3.88775 7.44482V1.0876246H6.77738V7.44482H3.88775ZM6.7755 7.44482V1.0876246H9.66513V7.44482H6.7755ZM9.66325 7.44482V1.0876246H12.5529V7.44482H9.66325ZM12.551 7.44482V1.0876246H15.4406V7.44482H12.551ZM15.4388 7.44482V1.0876246H18.3284V7.44482H15.4388ZM18.3265 7.44482V1.0876246H21.2161V7.44482H18.3265ZM21.2143 7.44482V1.0876246H24.1039V7.44482H21.2143ZM24.102 7.44482V1.0876246H26.9916V7.44482H24.102ZM26.9898 7.44482V1.0876246H29.8794V7.44482H26.9898ZM1 13.4448V7.08762H3.88963V13.4448H1ZM3.88775 13.4448V7.08762H6.77738V13.4448H3.88775ZM6.7755 13.4448V10.26622H9.66513V13.4448H6.7755ZM9.66325 13.4448V7.08762H12.5529V13.4448H9.66325ZM12.551 13.4448V7.08762H15.4406V13.4448H12.551ZM15.4388 13.4448V7.08762H18.3284V13.4448H15.4388ZM18.3265 13.4448V7.08762H21.2161V13.4448H18.3265ZM21.2143 13.4448V7.08762H24.1039V13.4448H21.2143ZM24.102 13.4448V10.26622H26.9916V13.4448H24.102ZM26.9898 13.4448V7.08762H29.8794V13.4448H26.9898ZM29.8775 13.4448V7.08762H32.7671V13.4448H29.8775ZM3.88775 19.4448V13.0876H6.77738V19.4448H3.88775ZM6.7755 19.4448V13.0876H9.66513V19.4448H6.7755ZM9.66325 19.4448V13.0876H12.5529V19.4448H9.66325ZM12.551 19.4448V13.0876H15.4406V19.4448H12.551ZM15.4388 19.4448V13.0876H18.3284V19.4448H15.4388ZM18.3265 19.4448V13.0876H21.2161V19.4448H18.3265ZM21.2143 19.4448V13.0876H24.1039V19.4448H21.2143ZM24.102 19.4448V13.0876H26.9916V19.4448H24.102ZM26.9898 19.4448V13.0876H29.8794V19.4448H26.9898ZM3.88775 25.4448V19.0876H6.77738V25.4448H3.88775ZM9.66325 25.4448V19.0876H12.5529V25.4448H9.66325ZM21.2143 25.4448V19.0876H24.1039V25.4448H21.2143ZM26.9898 25.4448V19.0876H29.8794V25.4448H26.9898Z"
        fill="#D97757"
      />
      <rect x="6" y="7" width="22" height="5" fill="#D97757" />
      <rect x="24" y="10" width="3" height="2" fill="#1F1F1F" />
      <rect x="7" y="10" width="3" height="2" fill="#1F1F1F" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* 内联依赖 3:XMn @295817-295835(评分星钮)                             */
/* ------------------------------------------------------------------ */

export interface XMnProps {
  rating: number;
  onClick: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  isHovered: boolean;
}

/** 原 XMn @295817-295835 —— aria-label "Rate {n} stars";hover 时星形填充 currentColor */
export function XMn({ rating, onClick, onMouseEnter, onMouseLeave, isHovered }: XMnProps): ReactNode {
  return (
    <button className={rr.starButton} onClick={onClick} onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave} aria-label={`Rate ${rating} stars`}>
      <svg className={rr.star} width="16" height="16" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M10 1L12.9389 6.90983L19.5106 7.90983L14.7553 12.5902L15.8779 19.0902L10 16L4.12215 19.0902L5.24472 12.5902L0.489435 7.90983L7.06107 6.90983L10 1Z"
          fill={isHovered ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* 内联依赖 4:QMn @295847-295860(右上关闭钮,仅 rating 分支)           */
/* ------------------------------------------------------------------ */

export interface QMnProps {
  onClick: () => void;
}

/** 原 QMn @295847-295860 —— 8×8 X 形,aria-label "Close banner" */
export function QMn({ onClick }: QMnProps): ReactNode {
  return (
    <button className={rr.closeButton} onClick={onClick} aria-label="Close banner">
      <svg width="8" height="8" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M1 1L13 13M1 13L13 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* 内联依赖 5:c7e @255115(=swn=Vt(rwn) @255089-255112,heroicons 箭头)  */
/* ------------------------------------------------------------------ */

export interface HeroiconProps extends SVGProps<SVGSVGElement> {
  title?: string;
  titleId?: string;
}

/**
 * 原 rwn @255089-255112;c7e @255115 = swn = Vt(rwn),forwardRef 双层别名,导出单名。
 * Object.assign({静态属性}, n) 的覆盖次序在 JSX 中即 {…静态} 后置 {...props}。
 */
// 与 recovered/gy.tsx 的 eu(XMark)结构同型但 path 不同,非同一图标;
// 若并行转写方也内联了 c7e,集成时去重:
export const c7e = forwardRef<SVGSVGElement, HeroiconProps>(function rwn(
  { title, titleId, ...props }: HeroiconProps,
  ref,
): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...props}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
      />
    </svg>
  );
});

/* ------------------------------------------------------------------ */
/* 内联依赖 6:p7e @255316(=ywn=Vt(_wn) @255290-255313,heroicons 心形)  */
/* ------------------------------------------------------------------ */

/**
 * 原 _wn @255290-255313;p7e @255316 = ywn = Vt(_wn),forwardRef 双层别名,导出单名。
 */
// 与其他 recovered 文件可能重复,集成时去重:
export const p7e = forwardRef<SVGSVGElement, HeroiconProps>(function _wn(
  { title, titleId, ...props }: HeroiconProps,
  ref,
): ReactNode {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      data-slot="icon"
      ref={ref}
      aria-labelledby={titleId}
      {...props}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
      />
    </svg>
  );
});

/* ------------------------------------------------------------------ */
/* DPt @295543-295816                                                  */
/* ------------------------------------------------------------------ */

/**
 * DPt @295543-295816 —— review 上行横幅。
 * JSX 组件名需大写,以下别名仅改名引用,React 元素类型与原压缩名组件一致:
 */
const WriteReviewIcon = c7e; // 原 c7e @255115
const HeartIcon = p7e; // 原 p7e @255316

export function DPt({ context, session, otherPopupsVisible }: DPtProps): ReactNode {
  /** 原 i,o @295544:五态状态机 */
  const [mode, setMode] = useState<ReviewUpsellMode>("rating");
  /** 原 r,s @295545:hover 中的星号(null = 无 hover) */
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  /** 原 a,l @295546:已选星数 */
  const [stars, setStars] = useState<number | null>(null);
  /** 原 c,d @295547:切态过渡遮罩开关 */
  const [transitioning, setTransitioning] = useState(false);
  /** 原 u,h @295548:致谢分支产生的 dismiss 落点 */
  const [dismissStep, setDismissStep] = useState<ReviewUpsellDoneStep | null>(null);
  /** 原 p @295549:上一态(useRef "rating") */
  const prevMode = useRef<ReviewUpsellMode>("rating");
  /** 原 f @295550:shown 埋点只发一次(跨 otherPopupsVisible 抖动) */
  const shownLogged = useRef(false);

  // 原 Z(…, [n, t]) @295552-295562:首次可见时发 review_upsell_shown
  useEffect(() => {
    if (!otherPopupsVisible && !shownLogged.current) {
      shownLogged.current = true;
      const stats = RPt();
      session.logEvent("review_upsell_shown", {
        totalSessions: stats.totalSessions,
        recentSessions: stats.recentSessions,
      });
    }
  }, [otherPopupsVisible, session]);

  // 原 Z(…, [i]) @295563-295572:切态 500ms 过渡遮罩(原返回值经逗号表达式
  // 同时写回 p.current 并返回 clearTimeout cleanup,此处等价展开)
  useEffect(() => {
    if (prevMode.current !== mode) {
      setTransitioning(true);
      const timer = setTimeout(() => {
        setTransitioning(false);
      }, 500);
      prevMode.current = mode;
      return () => clearTimeout(timer);
    }
  }, [mode]);

  /** 原 g @295574-295581:选星(先埋点后切态) */
  function handleStarsSelected(selected: number) {
    setStars(selected);
    session.logEvent("review_upsell_stars_selected", { stars: selected });
    if (selected === 5) setMode("ask");
    else setMode("feedback");
  }

  /** 原 y @295582-295584:"Sure!" → review */
  function goReview() {
    setMode("review");
  }

  /** 原 b @295585-295593:"What? No!" → dismiss(step "favor-no") */
  function handleFavorNo() {
    session.logEvent("review_upsell_favor_no", {});
    context.dismissReviewUpsellBanner({
      stars: stars || void 0,
      lastModified: Date.now(),
      step: "favor-no",
    });
  }

  /** 原 _ @295594-295605:Give feedback → 打开反馈对话框,onSent 后进 thanks */
  function handleGiveFeedback() {
    session.logEvent("review_upsell_give_feedback", { stars: stars || void 0 });
    session.openFeedbackDialog("review_banner", {
      onSent: () => {
        setMode("thanks");
        setDismissStep("feedback-given");
      },
    });
  }

  /** 原 x @295606-295622:按 marketplaceType 跳评审页后进 thanks */
  function handleWriteReview() {
    let url: string | undefined;
    switch (context.marketplaceType) {
      case "openvsx":
        url = "https://open-vsx.org/extension/Anthropic/claude-code/reviews";
        break;
      case "vscode":
        url = "https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code&ssr=false#review-details";
        break;
    }
    session.logEvent("review_upsell_write_review", {
      stars: stars || void 0,
      marketplace: context.marketplaceType,
    });
    context.openURL(url);
    setMode("thanks");
    setDismissStep("review-written");
  }

  /** 原 w @295623-295643:关闭(dismiss step 优先取致谢落点,再按当前态推断) */
  function handleClose() {
    let step: ReviewUpsellDismissStep = "x-dismissed";
    if (dismissStep) step = dismissStep;
    else if (mode === "review") step = "review-close";
    else if (mode === "feedback") step = "feedback-closed";
    else if (mode === "thanks") step = "thanks-closed";
    session.logEvent("review_upsell_dismissed", { stars: stars || void 0, step });
    context.dismissReviewUpsellBanner({
      stars: stars || void 0,
      lastModified: Date.now(),
      step,
    });
  }

  if (otherPopupsVisible) return;

  if (mode === "rating")
    return (
      <div key="rating" className={rr.banner}>
        {transitioning && <div className={rr.transitionOverlay} />}
        <QMn onClick={handleClose} />
        <div className={rr.content}>
          <Lg width={32} height={26} />
          <span className={rr.text}>
            {[
              "Rate Claude Code",
              context.marketplaceType === "vscode" ? " for VS Code" : " extension",
            ]}
          </span>
        </div>
        <div className={rr.stars}>
          {[1, 2, 3, 4, 5].map((star) => (
            <XMn
              key={star}
              rating={star}
              onClick={() => handleStarsSelected(star)}
              onMouseEnter={() => setHoveredStar(star)}
              onMouseLeave={() => setHoveredStar(null)}
              isHovered={hoveredStar !== null && star <= hoveredStar}
            />
          ))}
        </div>
      </div>
    );

  if (mode === "ask")
    return (
      <div key="ask" className={rr.banner}>
        {transitioning && <div className={rr.transitionOverlay} />}
        <div className={rr.content}>
          <Lg width={32} height={26} />
          <span className={rr.text}>Can I ask for a favor?</span>
        </div>
        <div className={rr.actions}>
          <button className={rr.textButton} onClick={handleFavorNo}>
            What? No!
          </button>
          <button className={rr.feedbackButton} onClick={goReview}>
            Sure!
          </button>
        </div>
      </div>
    );

  if (mode === "review")
    return (
      <div key="review" className={`${rr.banner} ${rr.bannerVertical}`}>
        {transitioning && <div className={rr.transitionOverlay} />}
        <div className={rr.content}>
          <Lg width={32} height={26} />
          <span className={rr.text}>
            {[
              "If I've been helpful to you, I'd love a review on the",
              " ",
              context.marketplaceType === "openvsx" ? "OpenVSX" : "VS Code",
              " ",
              "marketplace!",
            ]}
          </span>
        </div>
        <div className={rr.actions}>
          <button className={rr.feedbackButton} onClick={handleWriteReview}>
            <WriteReviewIcon width={16} height={16} />
            Write review
          </button>
          <button className={rr.textButton} onClick={handleClose}>
            Close
          </button>
        </div>
      </div>
    );

  if (mode === "feedback")
    return (
      <div key="feedback" className={`${rr.banner} ${rr.bannerVertical}`}>
        {transitioning && <div className={rr.transitionOverlay} />}
        <div className={rr.content}>
          <APt width={32} height={26} />
          <span className={rr.text}>
            How can I do better? We would love to hear your feedback!
          </span>
        </div>
        <div className={rr.actions}>
          <button className={rr.feedbackButton} onClick={handleGiveFeedback}>
            Give feedback
          </button>
          <button className={rr.textButton} onClick={handleClose}>
            Close
          </button>
        </div>
      </div>
    );

  return (
    <div key="thankyou" className={rr.banner}>
      {transitioning && <div className={rr.transitionOverlay} />}
      <div className={rr.content}>
        <Lg width={32} height={26} />
        <HeartIcon width={20} height={20} className={rr.heartIcon} />
        <span className={rr.text}>Thank you very much for the feedback!</span>
      </div>
      <div className={rr.actions}>
        <button className={rr.textButton} onClick={handleClose}>
          Close
        </button>
      </div>
    </div>
  );
}
