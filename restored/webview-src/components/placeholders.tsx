/**
 * placeholders.tsx —— 共享符号统一出口（barrel）。
 *
 * 本文件**只做 re-export，不定义组件实现**。
 *
 * 2026-12-05 去重：本文件曾内联一份 ChatComposer 的完整副本
 * （原版 FPt @296031-297395 + PPt @295912-296024，约 5,700 行），与
 * components/ChatComposer.tsx 双份真身并存且已漂移（内联副本仍带 mount-focus
 * 行为，真身已按第 29 轮结论移除）。修复只落一边即产生“改了没用”的假象。
 * 现实现以 ChatComposer.tsx 为唯一真身，本文件仅转出类型与共享符号。
 *
 * 约束：barrel 不得 import 任何组件实现——ChatComposer 在模块初始化期即绑定
 * 本文件转出的图标/横幅（const Gy = gy 等），若本文件反向 import ChatComposer
 * 会形成初始化环，绑定值变为 undefined。故 ChatComposer 的运行时符号不在此转出，
 * 需要者直接 import "./ChatComposer"。
 */

// ./ChatComposer —— 仅类型（编译期擦除，不产生运行时边）
export type {
  PastesState,
  PermissionMode,
  CommandRecord,
  CommandAction,
  CommandRegistry,
  StripSummary,
  MentionFile,
  AttachedFile,
  ComposerHandle,
  ComposerContext,
  ComposerSession,
  ChatComposerProps,
  TerminalKickbackDialogProps,
} from "./ChatComposer";

/* ------------------------------------------------------------------ */
/* re-export 区 —— 共享符号经本文件统一出口                              */
/* 2026-11-17 恢复：并行会话 22:41 编辑事故丢失的 17 行 re-export。      */
/* 各符号定义位置经全树 grep 确认；注释保留原符号名与 pretty.js 行号。   */
/* 注：2026-12-05 去重后本文件不再有"自引用 import"（原 102-106 /        */
/* 4104-4133 行随内联副本一并删除），下列出口仍按原符号名保留。          */
/* ------------------------------------------------------------------ */

// ../store —— useSignals（hooks 语义 Dt）
export { useSignals } from "../store";
// ../announce —— 原 _g @255522（播报队列推送；AppShell 错误上报 / ChatComposer 错误日志共用）
export { announce as pushErrorLog } from "../announce";

// ./SmallComponents —— 宿主无响应提示族 + 基础控件
export { HOST_UNRESPONSIVE_MESSAGE } from "./SmallComponents"; // 原 fW @272081
export { HOST_RECOVERED_MESSAGE } from "./SmallComponents"; // 原 Wse @272086
export { shouldShowHostUnresponsive } from "./SmallComponents"; // 原 QIt @272091
export { EmptyTab as HostUnresponsiveNotice } from "./SmallComponents"; // 原 JIt @272098（emptyTab 容器内嵌 mW）
// 消费侧注释原指 Rb @255198（outline Check）；树内现只有 SmallComponents 的
// Axn→g5 @254740（solid Check）这一处 CheckIcon 定义，按实际定义位置转出。
export { CheckIcon } from "./SmallComponents";
export { Checkbox } from "./SmallComponents"; // 原 B7 @269462

// ./ModalDiffDialog —— 原 PEt @267196（AppShell 别名 za）
export { IconButton } from "./ModalDiffDialog";
// ./Onboarding —— 首跑引导（原 qse @273046）子系统
export { resetOnboarding } from "./Onboarding"; // 原 bIt
export { Onboarding as OnboardingPanel } from "./Onboarding"; // 原 qse @273046
// ./PluginsDialog —— 原 tr @272172 通用对话框外壳（本文件/各对话框经此解析）
export { Dialog } from "./PluginsDialog";
// ./PermissionBanners —— 原 Ch @266013 外链（Nm 规整 URL；Mb 阻止默认）
export { Ch as McpExternalLink } from "./PermissionBanners";
// ./MarkdownRenderer —— 原 c7t @264612 遥测注册（返回注销）
export { c7t as registerEventLogSink } from "./MarkdownRenderer";
// ./EmptyState —— 原 hW @271372（恒等，原体即如此）
export { hW as isOnboardingEnabledFlag } from "./EmptyState";
// ./ContentBlock —— 原 uH @255715 附件芯片入口（本文件自引用别名 UH 经此解析）
export { uH } from "./ContentBlock";
// ../styles —— OOQiHg 会话列表样式模块
export { sessionListPanel as sessionListStyles } from "../styles";

/* ── recovered/* 真身转写（2026-11-17，53 个丢失符号补齐）──────────────
 * 来源：并行会话 recovered/ 产物 52 文件 + LPt（本文件内联补转写）。
 * 注释保留原符号名与 pretty.js 行号；转写报告的锚点勘误随行标注。 */

// AppShell 消费簇：鉴权 / 埋点 / 图标 / 里程碑 / teleport / 会话对话框
export { AuthScreen } from "./recovered/AuthScreen"; // 原 Vse
export { createErrorReporter } from "./recovered/createErrorReporter"; // 原 uW @271062-271074
export { createStateChangeReporter } from "./recovered/createStateChangeReporter"; // 原 fIt @271055-271061
export { EditPencilHintIcon } from "./recovered/EditPencilHintIcon"; // 原 Use @272105-272118
export { findSessionSeed } from "./recovered/findSessionSeed"; // 原 Qfe @199985-199997
export { getNextMilestone } from "./recovered/getNextMilestone"; // 原 vIt @271361-271371
export { handleTeleportBranchClose } from "./recovered/handleTeleportBranchClose"; // 原 WFn @308847-308872
export { HistoryIcon } from "./recovered/HistoryIcon"; // 原 Hse @272064-272077
export { LearnClaudeCodeIcon } from "./recovered/LearnClaudeCodeIcon"; // 原 i7e(=Sxn)，Cxn @254620-254642
export { logHeaderStateWarning } from "./recovered/logHeaderStateWarning"; // 原 dA @271243-271248
export { MilestoneToastPopover } from "./recovered/MilestoneToastPopover"; // 原 rLt @273116-273157
export { NewSessionIcon } from "./recovered/NewSessionIcon"; // 原 eLt @272119-272134
export { Popover } from "./recovered/Popover"; // 原 rAe @308791-308846
export { registerAuthCommands } from "./recovered/registerAuthCommands"; // 原 MIt @271629-271632
export { RepoMismatchDialog } from "./recovered/RepoMismatchDialog"; // 原 sLt @273193-273301
export { runTracked } from "./recovered/runTracked"; // 原 xn @177665-177673
export { SessionStatusChip } from "./recovered/SessionStatusChip"; // 原 KIt @272050-272063
export { SessionsDialog } from "./recovered/SessionsDialog"; // 原 FFt @308231-308317
export { subscribeMilestoneToast } from "./recovered/subscribeMilestoneToast"; // 原 SIt @271474-271486
export { TeleportBranchDialog } from "./recovered/TeleportBranchDialog"; // 原 WFt @308342-308678
export { TeleportingView } from "./recovered/TeleportingView"; // 原 UFt @308750-308785
export { WorktreeIcon } from "./recovered/WorktreeIcon"; // 原 wIe @270188-270194

// McpDialog 消费簇
export { McpActionLink } from "./recovered/McpActionLink"; // 原 aa @266002-266012
export { McpAddServerForm } from "./recovered/McpAddServerForm"; // 原 MDt @284017-284284
export { McpRemoveControl } from "./recovered/McpRemoveControl"; // 原 yDt @282970-282984
export { McpServerFilterInput } from "./recovered/McpServerFilterInput"; // 原 $ae @284289-284310

// 会话列表簇（SessionList 主转写 recovered/SessionList.tsx；分组助手簇 NHe/Mhe @185825-185985）
export { SessionList } from "./recovered/SessionList"; // 原 Tle @306839-307887
export { normalizeGroups } from "./recovered/normalizeGroups"; // 原 NHe @185825-185828
export { createGroup } from "./recovered/createGroup"; // 原 I$ @185840-185852
export { moveMembersToGroup } from "./recovered/moveMembersToGroup"; // 原 r$t @185866-185883
export { toggleGroupCollapse } from "./recovered/toggleGroupCollapse"; // 原 OHe @185863-185865
export { renameGroup } from "./recovered/renameGroup"; // 原 MHe @185853-185859
export { deleteGroup } from "./recovered/deleteGroup"; // 原 PHe @185860-185862

// Composer 消费簇（本文件 4104-4133 自引用 import 块经这些出口解析）
export { Y7 } from "./recovered/Y7"; // @281192 终端图标
export { gy } from "./recovered/gy"; // 原 gy @290936-290956 横幅条基座（LPt 经本文件自引用绑定 Gy 使用）
export { wPt } from "./recovered/wPt"; // 原 wPt @294952-295016 refusal fallback 提示条
export { TPt } from "./recovered/TPt"; // 原 TPt @295330-295396 限流横幅（注释锚 295320 有偏）
export { GMn } from "./recovered/GMn"; // 原 GMn @295398-295499 admin request 内联操作（注释锚 295377 有偏）
export { sMt } from "./recovered/sMt"; // 原 sMt @290957-290977 Chrome MCP 横幅
export { DMt } from "./recovered/DMt"; // 原 DMt @292452-292478 Debugger MCP 横幅
export { gPt } from "./recovered/gPt"; // 原 gPt @294819+ Jupyter MCP 横幅
export { LPt } from "./recovered/LPt"; // 原 LPt @295279-295291（2026-12-05 自本文件内联块迁出，唯一真身）
export { DPt } from "./recovered/DPt"; // 原 DPt @295543-295816 review 上行横幅（注释锚 295510 有偏）
export { BMt } from "./recovered/BMt"; // 原 BMt @292699-292777 反馈问卷弹层
export { AMt } from "./recovered/AMt"; // 原 AMt @292092-292383 命令菜单弹层
export { IPt } from "./recovered/IPt"; // 原 IPt @295042-295278 Output Styles 选择弹层
export { rMt } from "./recovered/rMt"; // 原 rMt @290709-290930 @-mention 文件弹层
export { tMt } from "./recovered/tMt"; // 原 tMt @290336-290386 Account & usage 对话框
export { fPt } from "./recovered/fPt"; // 原 fPt @294516-294776 chin 栏（消解 4126/ChatComposer:4121 TS2724）
export { xPt } from "./recovered/xPt"; // 原 xPt @294916 麦克风 hover 定位容器（双层禁用纪律：占位）
export { yPt } from "./recovered/yPt"; // 原 yPt @294888-294913 录音音量波形（双层禁用纪律：占位）
export { mPt } from "./recovered/mPt"; // 原 mPt @294805-294818 麦克风图标（纯静态）
export { r7e } from "./recovered/r7e"; // 原 r7e = Rxn = Vt(Txn) @254698-254720 fastMode 火花图标
