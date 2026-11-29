/**
 * BMt —— 反馈问卷弹层(1:1 转写)。
 *
 * 原版符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   BMt @292699-292777(锚点)反馈问卷弹层本体:评分 banner(三个按钮
 *   Bad/Fine/Good)→ 反馈对话框 → "Thanks for the feedback!" 感谢条;
 *   otherPopupsVisible 时 banner 不显示,productFeedbackDisabled 时整层隐藏
 *   (依赖列表为空,本文件自含全部同区依赖符号)
 *   NMt @292480-292504  弹出闸门(模型白名单/最少轮数/全局最小间隔)
 *   MMt @292505-292508  真实用户轮数(过滤 synthetic/empty)
 *   PMt @292509-292515  最后一条 assistant 的 betaMessageId(默认 "unknown")
 *   iU  @292516-292518  问卷跟投框是否允许任意评分+转录
 *   VTe @292520-292522  survey 类型:disabled→"none",iU→"every_rating",否则"bad_only"
 *   OMt @292523-292529  无跟投原因枚举(refused/saved_locally/no_answer/gate_off/not_allowed)
 *   BNn @292529         感谢条默认展示 5000ms
 *   FMt @292530-292688  问卷状态机 hook(hidden/rating/feedbackDialog/thanks
 *                       + tengu_feedback_survey_event 埋点)
 *   X5  @292684-292686  恒等函数(埋点值透传,原体即如此)
 *   vy  @292681-292687  样式模块(wkOfug,6 类;= styles.ts styleswkOfug,逐字一致)
 *   HNn @292689-292692  评分→对话框标题(bad/good/fine)
 *   WNn @292694-292697  banner 按钮序(bad→fine→good)
 *   UNn @292778-292802  banner 关闭钮(X 图标 8×8,aria-label "Dismiss survey")
 *
 * 依赖(均已在既有文件还原,直接 import):
 *   Dt  = useSignals(原版 @preact/signals-react 自动订阅;取自 store.ts:79 的
 *         useSignals 导出——本文件经 import 使用,不另行定义)
 *   IA  @282198-282288 → ../FeedbackDialog 的 FeedbackDialog(1:1 还原,
 *         props isOpen/title/placeholder/onSubmit/onClose/openURL/savedLocally 全对齐)
 *   Lg  @281286-281299 → ../EmptyState 的 MascotLogo(SVG path 已核对逐字一致)
 *
 * hooks 语义:B=useState  G=useRef  Z=useEffect  ut=useCallback  At=useMemo
 *            m/k=createElement(已还原为字面 JSX);Dt=useSignals
 *
 * 保留原样的语义细节:
 *   - FMt 感谢条定时器 setTimeout((V) => V("hidden"), C.current, i) 三参形态
 *   - selectRating 判定 F = !feedbackDisabled && (rating==="bad" || iU(box,saved))
 *   - onFeedbackSubmitted 只在 dialog.box.logs_followup===true 时埋点/上送
 *   - 原版 return;(undefined) 转写为 return null(React 渲染语义等价)
 */

import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSignals as Dt } from "../../store";
import { styleswkOfug as vy } from "../../styles";
import { FeedbackDialog as IA } from "../FeedbackDialog";
import { MascotLogo as Lg } from "../EmptyState";

/* ════════════════════════════════════════════════════════════════════
 * 类型(宽松 interface,TODO: 按真实 wire 类型继续收窄)
 * ════════════════════════════════════════════════════════════════════ */

export type Rating = "bad" | "fine" | "good";
export type SurveyStep = "hidden" | "rating" | "feedbackDialog" | "thanks";

/** feedbackSurveyConfig(原版经 config.value?.feedbackSurveyConfig 读取;字段见 NMt/FMt) */
export interface FeedbackSurveyConfig {
  probability: number;
  onForModels: string[];
  hideThanksAfterMs: number;
  minTimeBeforeFeedbackMs: number;
  minUserTurnsBeforeFeedback: number;
  minTimeBetweenFeedbackMs: number;
  minUserTurnsBetweenFeedback: number;
  minTimeBetweenGlobalFeedbackMs: number;
  lastSurveyShownTime?: number;
  [k: string]: unknown;
}

/** surveyFollowupBox.value(原 iU/VTe/OMt 的 e 参数;可 undefined) */
export interface SurveyFollowupBox {
  every_rating?: boolean;
  transcript_allowed?: boolean;
  logs_followup?: boolean;
  [k: string]: unknown;
}

/** 问卷消息形状(原 l=e.messages.value;isEmpty/betaMessageId 经索引签名) */
interface SurveyChatMessage {
  type: string;
  isSynthetic?: boolean;
  isEmpty?: unknown;
  betaMessageId?: unknown;
  [k: string]: unknown;
}

/** FMt 的 session 参数(仅本弹层用到的成员) */
export interface FeedbackSurveySession {
  config: { value?: { feedbackSurveyConfig?: FeedbackSurveyConfig } };
  messages: { value: SurveyChatMessage[] };
  busy: { value: boolean };
  analyticsDisabled: { value: boolean };
  productFeedbackDisabled: { value: boolean };
  currentMainLoopModel: { value?: string };
  surveyFollowupBox: { value?: SurveyFollowupBox };
  feedbackSavedLocally: boolean;
  feedbackDisabled: boolean;
  logEvent: (name: string, data?: Record<string, unknown>) => void;
  logEventOnceProcessReady: (name: string, data?: Record<string, unknown>) => void;
  /** 原版 t.submitFeedback(a, iU(...) ? { survey } : void 0)(@292712) */
  submitFeedback: (
    text: string,
    payload?: { survey: { appearanceId: string; rating: Rating } } | undefined,
  ) => Promise<unknown>;
  [k: string]: unknown;
}

/** FMt 的 options 参数(@292530 调用点 BMt 内:{ suppressed: n }) */
export interface FeedbackSurveyOptions {
  suppressed: boolean;
}

/** feedbackDialog 步骤弹出的跟投对话框对象(原 o/z) */
export interface FeedbackSurveyDialog {
  rating: Rating;
  appearanceId: string;
  box?: SurveyFollowupBox;
  kind: "every_rating" | "bad_only";
  [k: string]: unknown;
}

/** S=埋点 options 第二参(原 V,{} 默认) */
interface SurveyLogOptions {
  response?: string;
  noFollowupReason?: string;
  charCount?: number;
  savedLocally?: boolean;
  onceProcessReady?: boolean;
  dialog?: FeedbackSurveyDialog;
}

/* ════════════════════════════════════════════════════════════════════
 * 纯函数依赖(NMt/MMt/PMt/iU/VTe/OMt/X5)
 * ════════════════════════════════════════════════════════════════════ */

/** NMt @292480 —— 本轮是否允许弹出问卷 */
export function NMt(e: {
  config: FeedbackSurveyConfig;
  now: number;
  sessionStartTime: number;
  userTurnCount: number;
  userTurnCountAtSessionStart: number;
  inSessionLastAppearance: { time: number; turnCount: number } | null;
  currentModel?: string;
  busy: boolean;
  analyticsDisabled: boolean;
}): boolean {
  let { config: t, now: n, inSessionLastAppearance: i } = e;
  if (e.busy || e.analyticsDisabled) return !1;
  if (t.onForModels.length === 0) return !1;
  if (
    !t.onForModels.includes("*") &&
    (!e.currentModel || !t.onForModels.includes(e.currentModel))
  )
    return !1;
  if (i) {
    if (n - i.time < t.minTimeBetweenFeedbackMs) return !1;
    if (e.userTurnCount < i.turnCount + t.minUserTurnsBetweenFeedback)
      return !1;
  } else {
    if (n - e.sessionStartTime < t.minTimeBeforeFeedbackMs) return !1;
    if (
      e.userTurnCount - e.userTurnCountAtSessionStart <
      t.minUserTurnsBeforeFeedback
    )
      return !1;
  }
  let o = Math.max(t.lastSurveyShownTime ?? 0, i?.time ?? 0);
  if (o > 0 && n - o < t.minTimeBetweenGlobalFeedbackMs) return !1;
  return !0;
}

/** MMt @292505 —— 真实用户轮数 */
export function MMt(e: SurveyChatMessage[]): number {
  return e.filter((t) => t.type === "user" && !t.isSynthetic && !t.isEmpty)
    .length;
}

/** PMt @292509 —— 最后一条 assistant 的 betaMessageId */
export function PMt(e: SurveyChatMessage[]): string {
  for (let t = e.length - 1; t >= 0; t--) {
    let n = e[t];
    if (n && n.type === "assistant" && n.betaMessageId) return n.betaMessageId as string;
  }
  return "unknown";
}

/** iU @292516 —— 跟投框允许任意评分+转录 */
export function iU(e: SurveyFollowupBox | undefined, t: boolean): boolean {
  return !t && e?.every_rating === !0 && e.transcript_allowed === !0;
}

/** VTe @292520 —— survey 类型 */
export function VTe(
  e: SurveyFollowupBox | undefined,
  t: boolean,
  n: boolean,
): "none" | "every_rating" | "bad_only" {
  if (n) return "none";
  return iU(e, t) ? "every_rating" : "bad_only";
}

/** OMt @292523 —— 无跟投原因 */
export function OMt(
  e: SurveyFollowupBox | undefined,
  t: boolean,
  n: boolean,
): "refused" | "saved_locally" | "no_answer" | "gate_off" | "not_allowed" {
  if (n) return "refused";
  if (t) return "saved_locally";
  if (e === void 0) return "no_answer";
  return e.transcript_allowed ? "gate_off" : "not_allowed";
}

/** BNn @292529 —— 感谢条默认展示时长 */
export const BNn = 5000;

/** X5 @292684 —— 恒等(埋点值透传,原体即如此) */
export function X5<T>(e: T): T {
  return e;
}

/* ════════════════════════════════════════════════════════════════════
 * FMt @292530-292688 —— 问卷状态机 hook
 * ════════════════════════════════════════════════════════════════════ */

export function FMt(e: FeedbackSurveySession, t: FeedbackSurveyOptions) {
  let [n, i] = useState<SurveyStep>("hidden"),
    [o, r] = useState<FeedbackSurveyDialog | null>(null),
    s = useRef(!1),
    a = e.config.value?.feedbackSurveyConfig,
    l = e.messages.value,
    c = e.busy.value,
    d = e.analyticsDisabled.value || e.productFeedbackDisabled.value,
    u = e.currentMainLoopModel.value,
    h = useMemo(() => MMt(l), [l]),
    p = useRef("unknown");
  p.current = PMt(l);
  let f = useRef(Date.now()),
    g = useRef(h),
    y = useRef(!1),
    b = useRef(c);
  if (c && !b.current) y.current = !0;
  if (((b.current = c), !y.current)) g.current = h;
  let _ = useRef<{ time: number; turnCount: number } | null>(null),
    x = useRef<number | null>(null),
    w = useRef(""),
    C = useRef(BNn);
  if (a) C.current = a.hideThanksAfterMs;
  let S = useCallback(
    (D: string, V: SurveyLogOptions = {}) => {
      let q = {
        event_type: X5(D),
        appearance_id: X5(V.dialog?.appearanceId ?? w.current),
        survey_type: X5("session"),
        surface: X5("ide"),
        last_assistant_message_id: X5(p.current),
        response: V.response === void 0 ? void 0 : X5(V.response),
        followup_box: X5(
          V.dialog?.kind ??
            VTe(
              e.surveyFollowupBox.value,
              e.feedbackSavedLocally,
              e.feedbackDisabled,
            ),
        ),
        no_followup_reason:
          V.noFollowupReason === void 0 ? void 0 : X5(V.noFollowupReason),
        char_count: V.charCount,
        saved_locally: V.savedLocally,
      };
      if (V.onceProcessReady === !0)
        e.logEventOnceProcessReady("tengu_feedback_survey_event", q);
      else e.logEvent("tengu_feedback_survey_event", q);
    },
    [e],
  );
  useEffect(() => {
    if (n !== "hidden" || !a || t.suppressed) return;
    if (x.current === h) return;
    if (
      !NMt({
        config: a,
        now: Date.now(),
        sessionStartTime: f.current,
        userTurnCount: h,
        userTurnCountAtSessionStart: g.current,
        inSessionLastAppearance: _.current,
        currentModel: u,
        busy: c,
        analyticsDisabled: d,
      })
    )
      return;
    if (((x.current = h), Math.random() > a.probability)) return;
    ((w.current = globalThis.crypto.randomUUID()),
      (_.current = { time: Date.now(), turnCount: h }),
      i("rating"),
      S("appeared"));
  }, [n, a, t.suppressed, h, c, d, u, S]);
  let E = useCallback(
      (D: Rating) => {
        let V = e.surveyFollowupBox.value,
          q = e.feedbackSavedLocally,
          F = !e.feedbackDisabled && (D === "bad" || iU(V, q));
        if (
          (S("responded", {
            response: D,
            noFollowupReason: F ? void 0 : OMt(V, q, e.feedbackDisabled),
          }),
          !F)
        ) {
          i("thanks");
          return;
        }
        s.current = !1;
        let z: FeedbackSurveyDialog = {
          rating: D,
          appearanceId: w.current,
          box: V,
          // 第三参固定 !1(disabled=false)→ VTe 结果不含 "none"
          kind: VTe(V, q, !1) as "every_rating" | "bad_only",
        };
        if ((r(z), i("feedbackDialog"), V?.logs_followup === !0))
          S("followup_prompt_appeared", { dialog: z });
      },
      [S, e],
    ),
    I = useCallback(() => {
      S("responded", { response: "dismissed" });
      i("hidden");
    }, [S]),
    L = useCallback(
      (D: string, V: Promise<unknown>) => {
        s.current = !0;
        if (o?.box?.logs_followup !== !0) return;
        let q = e.feedbackSavedLocally;
        S("followup_submitted", {
          charCount: Array.from(D.trim()).length,
          savedLocally: q,
          dialog: o,
          onceProcessReady: !0,
        });
        if (q) return;
        V.catch(() => !1).then((F) =>
          S(F ? "followup_text_submitted" : "followup_text_failed", {
            dialog: o,
            onceProcessReady: !0,
          }),
        );
      },
      [o, S, e],
    ),
    R = useCallback(() => {
      if (o?.box?.logs_followup === !0 && !s.current)
        S("followup_skipped", { dialog: o });
      r(null);
      i("thanks");
    }, [o, S]);
  useEffect(() => {
    if (n !== "thanks") return;
    // 原版三参 setTimeout:setState 经第 3 参传入回调后调用
    let D = setTimeout((V: (s: SurveyStep) => void) => V("hidden"), C.current, i);
    return () => clearTimeout(D);
  }, [n]);
  return {
    step: n,
    dialog: n === "feedbackDialog" ? o : null,
    selectRating: E,
    dismiss: I,
    onFeedbackSubmitted: L,
    onFeedbackDialogClosed: R,
  };
}

/* ════════════════════════════════════════════════════════════════════
 * 文案/样式常量(vy/HNn/WNn)
 * ════════════════════════════════════════════════════════════════════ */

/** HNn @292689 —— 评分→对话框标题 */
export const HNn: Record<Rating, string> = {
  bad: "What went wrong?",
  good: "What went well?",
  fine: "Tell us more",
};

/** WNn @292694 —— banner 按钮序(bad→fine→good) */
export const WNn: { rating: Rating; label: string }[] = [
  { rating: "bad", label: "Bad" },
  { rating: "fine", label: "Fine" },
  { rating: "good", label: "Good" },
];

/* ════════════════════════════════════════════════════════════════════
 * UNn @292778-292802 —— banner 关闭钮(X 图标,aria-label "Dismiss survey")
 * ════════════════════════════════════════════════════════════════════ */

export function UNn({ onClick: e }: { onClick: () => void }): ReactNode {
  return (
    <button
      className={vy.closeButton}
      onClick={e}
      aria-label="Dismiss survey"
      type="button"
    >
      <svg
        width="8"
        height="8"
        viewBox="0 0 14 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M1 1L13 13M1 13L13 1"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════════
 * BMt @292699-292777 —— 反馈问卷弹层(锚点本体)
 * ════════════════════════════════════════════════════════════════════ */

export interface BMtProps {
  /** 原 e —— context.openURL 供反馈对话框 Learn more 链接 */
  context: { openURL: (url: string) => void; [k: string]: unknown };
  /** 原 t —— 会话 store */
  session: FeedbackSurveySession;
  /** 原 n —— 其它弹层可见时 banner 挂起(对话框仍显示) */
  otherPopupsVisible: boolean;
}

export function BMt({
  context: e,
  session: t,
  otherPopupsVisible: n,
}: BMtProps): ReactNode {
  Dt();
  let i = FMt(t, { suppressed: n });
  if (i.step === "hidden" || t.productFeedbackDisabled.value) return null; // 原 return;
  if (i.step === "feedbackDialog" && i.dialog) {
    let { rating: o, appearanceId: r, box: s } = i.dialog;
    return (
      <IA
        isOpen
        title={HNn[o]}
        placeholder={o === "fine" ? "Add a note (optional)" : void 0}
        onSubmit={(a) =>
          i.onFeedbackSubmitted(
            a,
            t.submitFeedback(
              a,
              iU(s, t.feedbackSavedLocally)
                ? { survey: { appearanceId: r, rating: o } }
                : void 0,
            ),
          )
        }
        onClose={i.onFeedbackDialogClosed}
        openURL={e.openURL}
        savedLocally={t.feedbackSavedLocally}
      />
    );
  }
  if (n) return null; // 原 return;
  if (i.step === "rating")
    return (
      <div className={vy.banner} key="rating">
        <UNn onClick={i.dismiss} />
        <div className={vy.content}>
          <Lg width={32} height={26} />
          <span className={vy.text}>
            How is Claude doing this session?
          </span>
        </div>
        <div className={vy.actions}>
          {WNn.map((o) => (
            <button
              key={o.rating}
              className={vy.choiceButton}
              onClick={() => i.selectRating(o.rating)}
              type="button"
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div className={vy.banner} key="thanks">
      <div className={vy.content}>
        <Lg width={32} height={26} />
        <span className={vy.text}>Thanks for the feedback!</span>
      </div>
    </div>
  );
}
