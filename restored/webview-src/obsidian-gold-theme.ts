/**
 * obsidian-gold-theme.ts —— 主题覆盖层（2026-11-29 调整为「官方配色 + 用户气泡保留」）。
 *
 * 机制:在真实 webview 启动(main.tsx)时注入 <style id="claude-obsidian-gold-theme">。
 *
 * 历史沿革:
 *   本文件原为「黑曜金 (Obsidian Gold)」全局主题覆盖层,用 :root/html/body !important
 *   把宿主注入的 --vscode-* 变量与 --brand / --cds-* 品牌色整体替换为黑曜石底 + 香槟金。
 *   2026-11-29 按用户要求还原为官方 CDS 配色(陶土橙 #c6613f + 象牙白 #faf9f5,
 *   明暗与表面色阶跟随 IDE / 宿主变量),仅保留用户消息气泡的定制外观。
 *
 * 保留项(有意):
 *   1. 用户消息气泡:深蓝实底 + 亮蓝正文 + 蓝调选区(色值同原定制,一字未改)。
 *   2. 暗色暖调"五级海拔"色阶(2026-11-29 二次迭代):画布 #232220 / 卡片 #2c2a26 /
 *      代码井 #191816 / 输入区 #302e2a / 浮层 #2e2c28,并配顶栏内凹渐变、输入区
 *      浮起投影、代码块发丝边、暖色胶囊滚动条、auto 模式琥珀聚焦环。
 *      只作用于 --app-* 抽象层与几何阴影,不向 --vscode-* 赋值;亮色 IDE 下
 *      由 body.vscode-light 块交还宿主并中性化重投影。
 *   3. 纯功能性打磨,不含任何品牌配色:滚动羽化遮罩、窄容器适配、手风琴过渡、
 *      等宽数字防抖动、减弱动态效果兜底、按钮物理按压弹簧。
 *   4. 控件(按钮)色层(2026-11-29 五轮):把 --app-button-background 从
 *      --vscode-button-background 改钉到官方 clay #c6613f。权限确认弹窗的选中项、
 *      各 modal 的 primaryButton、checkbox/radio、当前页签、toggle 轨道原本全跟随
 *      IDE 蓝(#0078d4/#0e639c),在暖陶土画布上就是"弹窗按钮配色有问题"。
 *
 * 移除项:
 *   - 所有 --brand / --cds-clay* / --cds-fill-brand* 金色覆盖。
 *   - 所有 --vscode-* 底色/前景/按钮/徽章/滚动条/进度条等黑曜石与金色覆盖。
 *   - 金色阴影、金色边框、金色渐变、金色高亮等色值规则。
 * 原始黑曜金版本备份于 obsidian-gold-theme.ts.bak.20261129,需要还原随时取回。
 */

import {
  TOOL_CARD_ENHANCE_CSS,
  installToolCardEnhancements,
} from "./toolCardEnhance";
import {
  SESSION_DRAG_FIX_CSS,
  installSessionDragFix,
} from "./sessionDragFix";

const THEME_OVERRIDES_CSS = `
/* ═══ 滚动羽化遮罩的 @property 注册(功能所需,非配色) ═══ */
@property --cds-scroll-fade-top {
  syntax: "<length>";
  inherits: false;
  initial-value: 0px;
}

@property --cds-scroll-fade-bottom {
  syntax: "<length>";
  inherits: false;
  initial-value: 0px;
}

/* ═══ 动效常量(移植自 open-claude-ui CDS v5.11492.5,无配色) ═══ */
:root {
  --cds-btn-spring: linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1.004 83.8%, 1);
  --cds-ease-snap: cubic-bezier(.32, .72, 0, 1);
  --cds-scroll-fade-size: 24px;
}

/* ═══ 阅读栏宽度:维持官方原版,主题层一个字都不动 ═══
   官方几何(见官方 index.css):
     · 正文列 .turn_07S1Yg —— **没有任何宽度限制**,而 .messagesContainer
       是 flex column,.turn 作为 flex item 默认 stretch → 正文自适应撑满内容盒;
     · 忙碌状态行 .spinnerRow_07S1Yg —— 同样无宽度限制,stretch 到内容盒左边缘;
     · 输入区三兄弟(.inputWrapper_cKsPxg / .inputContainer_07S1Yg /
       .permissionsContainer_07S1Yg)—— 官方写死 max-width:680px 居中。

   也就是说官方原版本来就是"上面一栏撑满、下面一条 680px 窄柱,中心对齐"。
   我曾经两次动过这里:
     · 十六轮:给正文列加 max-width:48rem(768px) → 与输入框左右边界错位,用户指认;
     · 十八轮:把 680px 抽成 --cds-content-max:960px 并让**输入框也跟着变宽**
       → 用户明确要求"输入框保持原来的"。
   现在彻底回退:主题层不再出现任何针对 .turn / .spinnerRow / 输入区三兄弟的
   宽度或 max-width 覆盖,官方几何原样保留 —— 正文自适应(阅读栏想多宽有多宽),
   输入框固定 680px 居中。 */

/* ═══ 用户消息气泡(保留的定制外观:深蓝实底 + 亮蓝正文 + 蓝调选区) ═══
   注意:这三个变量是气泡的"本体"而不是品牌配色——删掉它们气泡会退回
   index.css 里 rgba(0,119,255,0.20) 的淡雾底,暗色下几乎看不见。
   值取自原黑曜金定制,一字未改。 */
:root {
  --incipit-user-bubble-bg: #143252;
  --incipit-user-bubble-fg: #89c4ff;
  --incipit-user-bubble-radius: 10px;
}

/* ═══ 暗色暖调表面色阶(五级海拔,作用在 --app-* 抽象层) ═══
   为什么覆盖 --app-* 而不是 --vscode-*:
     --app-* 是插件自己的设计抽象层(index.css 里 --app-primary-background:
     var(--vscode-sideBar-background) 等),覆盖它等于换"调色板"而不改"数据源";
     宿主 --vscode-* 保持原样,亮色 IDE / 高对比主题下仍可回落,不至于把
     IDE 的语义色一起劫持(那正是黑曜金版本被诟病的地方)。

   2026-11-29 二次迭代:上一版全用 #262624 一个值,整屏只剩 8 个灰阶的差,
   视觉上糊成一片(用户反馈"看着也不好看")。本版按 Claude 桌面端的
   "光从上往下打"逻辑改成五级海拔:
     ① 画布 #232220(会话地面)
     ② 卡片/工具块 #2c2a26(比画布高一级,受光)
     ③ 代码井 #191816(比画布低一级,内凹)
     ④ 输入区 #302e2a(浮在画布之上,另配投影)
     ⑤ 浮层 #2e2c28(菜单/徽章,最高)
   强调色仍只用官方陶土 #d97757 与 clay 按钮 #c6613f,不引入第三种品牌色。 */
:root {
  /* ① 画布 —— 压深一档,让上面的卡片真正浮起来 */
  --app-primary-background: #1e1d1b;
  --app-secondary-background: #191817;
  --app-header-background: #1a1917;
  --app-primary-foreground: #f7f6f1;
  --app-secondary-foreground: #bdbab0;
  --app-disabled-foreground: #6e6b63;
  --app-primary-border-color: rgba(245, 244, 239, 0.11);
  --app-claude-slate: #191817;

  /* ② 卡片 / 工具块 —— 提亮一档,受光面 */
  --app-tool-background: #2e2c28;
  --app-widget-border: rgba(245, 244, 239, 0.15);

  /* ③ 代码井 —— 再压深,内凹 */
  --app-code-background: #151412;
  --app-inline-code-foreground: #eeb18f;
  --app-inline-code-background: rgba(217, 119, 87, 0.15);

  /* ④ 输入区 —— 浮得更高 */
  --app-input-background: #323029;
  --app-input-foreground: #faf9f5;
  --app-input-border: rgba(245, 244, 239, 0.13);
  --app-input-placeholder-foreground: #918e85;
  --app-input-secondary-background: #323029;
  --app-input-secondary-foreground: #faf9f5;
  /* 输入框聚焦环:官方 clay 半透明,替代 IDE 里偏荧光的橙 */
  --app-input-active-border: rgba(217, 119, 87, 0.55);

  /* ⑤ 浮层 */
  --app-menu-background: #2f2d29;
  --app-menu-foreground: #f7f6f1;
  --app-menu-border: rgba(245, 244, 239, 0.13);
  --app-menu-selection-background: #c6613f;
  --app-menu-selection-foreground: #ffffff;
  --app-badge-background: #4a473f;
  --app-badge-foreground: #f7f6f1;

  --app-list-hover-background: rgba(245, 244, 239, 0.055);
  --app-list-active-background: #c6613f;
  --app-list-active-foreground: #ffffff;
  --app-list-drop-background: rgba(217, 119, 87, 0.18);

  --app-link-foreground: #7fb2f0;
  --app-warning-accent: #e5a54b;
  --app-claude-orange: #d97757;
  --app-claude-clay-button-orange: #c6613f;
  --app-claude-ivory: #f7f6f1;
}

/* ═══ 控件层:弹窗 / 菜单 / 复选框的按钮配色(2026-11-29 第五轮) ═══
   用户反馈"其他弹窗窗口里的按钮配色有问题",根因在 index.css:

     --app-button-background: var(--vscode-button-background)

   这一行让所有"语义为按钮"的东西直接跟着 IDE 走 —— 权限确认弹窗里被
   选中的那一项(.permissionRequestContainer_qlaBag[data-focused-index])、
   各 modal 的 .primaryButton_*(确认/继续/保存)、对话框里的 .button_Krs1lQ、
   checkbox 勾选态、radio 圆点、当前页签下划线,全是 IDE 的蓝色
   (#0078d4 / #0e639c)。蓝按钮压在暖陶土画布上,就是"配色有问题"。

   这里只重钉"控件色",仍不碰 --vscode-*:
     主按钮 = 官方 clay #c6613f(与已用的 --app-menu-selection-background、
              .button_GujgUQ.primary 同源,不引入新品牌色)
     hover  = 提亮一档 #d2714c(暗色下变亮才像"受光",变暗会糊进画布)
     accent = 陶土橙 #d97757(多处拿它当图标/文字色,比 #c6613f 更亮更可读)
     ghost  = 低透明度暖白(替代 IDE 的 --vscode-toolbar-hoverBackground,
              某些主题里那是很重的灰,secondary 按钮 hover 会突然变脏)
   白色文字配 clay 的对比度 4.0:1,且按钮文字本就走 700 粗体,可读性够;
   若改成更深的 clay 会与已有的菜单选中色脱节,故按同源处理。 */
:root {
  --app-button-background: #c6613f;
  --app-button-foreground: #ffffff;
  --app-button-hover-background: #d2714c;
  --app-ghost-button-hover-background: rgba(245, 244, 239, 0.09);
  --app-accent-color: #d97757;
  /* 努力度滑条的填充:官方借 --vscode-inputOption-activeBorder(IDE 蓝)当进度色,
     一根蓝色进度条横在暖陶土输入区里,是同一类"跟 IDE 走"的漏口。 */
  --app-effort-fill-color: var(--app-claude-orange);
  /* plan 模式:官方把这一档绑到 IDE 主按钮色(蓝),所以它天生与暖色画布格格不入。
     换色时曾经直接给成 clay #d97757,结果与默认发送键的 #c6613f 几乎同色,
     模式区分彻底丢失。这里改用调色板里已有的琥珀警示色 #e5a54b:
     色相 38° 与 clay 的 19° 拉开一档,且同属暖family,不引入外来蓝。 */
  --app-plan-mode-color: #e5a54b;
  /* 控件内发丝边:弹窗里的"未选中选项行"、modal 里的 secondary 按钮都靠它定形。
     默认 #ffffff1a 在 #1e1d1b 画布上几乎看不见,抬到 14% 才像"有个框"。
     亮色 IDE 已在 body.vscode-light 块里换回 #00000012,不会漏到浅底。 */
  --app-transparent-inner-border: rgba(245, 244, 239, 0.14);
  /* 错误/危险统一到同一支暖红。官方 --app-error-foreground 取 IDE 的
     errorForeground(#f48771),那支偏粉的珊瑚红压在 clay 旁边像"脏粉";
     MCP/Hook 弹窗里的 danger 按钮与提示条还用了一种更暗的硬编码 #c74e39
     (为浅底设计),在暗色弹窗上对比只有 3.3:1。这里统一为 #f0796a:
     与 danger 按钮、错误提示、状态点同源,且在白底上不会漏出去(浅色块已回滚)。 */
  --app-error-foreground: #f0796a;
  /* 次级按钮:官方没有对应的 --app-* 抽象,而设置中心的按钮写在 style 里
     (样式表够不着),只能给它一对与弹窗次级按钮同源的值(第七轮的 #2e2c28
     / #3a3830),否则它会直接取宿主的蓝灰 #3a3d41。 */
  --app-secondary-button-background: #2e2c28;
  --app-secondary-button-foreground: #e9e7df;
  --app-secondary-button-hover-background: #3a3830;
  /* 设置中心左侧导航的选中项:整行宽,按第九轮的尺子用染色而不是实底,
     文字保持前景色(实底 clay 上必须换白字,导航项不适用)。 */
  --app-nav-active-background: rgba(198, 97, 63, 0.16);
  --app-nav-active-foreground: var(--app-primary-foreground);
}

/* 亮色 IDE 下把这些抽象层交还宿主,保持官方亮色的暖白观感 */
body.vscode-light,
body.vscode-high-contrast-light {
  --app-primary-background: var(--vscode-sideBar-background);
  --app-secondary-background: var(--vscode-editor-background);
  --app-primary-foreground: var(--vscode-foreground);
  --app-secondary-foreground: var(--vscode-descriptionForeground);
  --app-header-background: var(--vscode-sideBar-background);
  --app-primary-border-color: var(--vscode-sideBarActivityBarTop-border);
  --app-input-background: var(--vscode-input-background);
  --app-input-foreground: var(--vscode-input-foreground);
  --app-input-border: var(--vscode-input-border, #7f7f7f66);
  --app-code-background: var(--vscode-textCodeBlock-background, #7f7f7f26);
  --app-badge-background: var(--vscode-badge-background);
  --app-badge-foreground: var(--vscode-badge-foreground);
  /* 控件层里两条"暗色专用"的值在浅底上必须换回来:
     发丝边 14% 暖白在白底等于消失,ghost hover 的暖白雾同理。 */
  --app-transparent-inner-border: rgba(0, 0, 0, 0.07);
  --app-ghost-button-hover-background: var(--vscode-toolbar-hoverBackground);
  /* 暖红在浅底上对比不足 3:1,错误文案会糊 —— 交还宿主的 IDE 红 */
  --app-error-foreground: var(--vscode-errorForeground);
  /* 琥珀同理:白底上只有 2:1,警示文字必须回到宿主的深黄 */
  --app-warning-foreground: var(--vscode-editorWarning-foreground, #bf8803);
  --app-warning-background: color-mix(in srgb, var(--vscode-editorWarning-foreground, #bf8803) 8%, transparent);
  /* 录音态的暖红在白底上只有 2.7:1 —— 压深到 #c4442c(5:1),药丸底色同步减淡 */
  --app-recording-foreground: #c4442c;
  --app-recording-background: rgba(196, 68, 44, 0.10);
  /* 等待中的状态点跟随宿主的警示黄,别用暗色那支浅琥珀 */
  --app-status-pending: var(--app-warning-foreground);
  /* 次级按钮与导航选中项交还宿主(浅底上 clay 染色会发脏) */
  --app-secondary-button-background: var(--vscode-button-secondaryBackground);
  --app-secondary-button-foreground: var(--vscode-button-secondaryForeground);
  --app-secondary-button-hover-background: var(--vscode-button-secondaryHoverBackground);
  --app-nav-active-background: var(--vscode-list-activeSelectionBackground);
  --app-nav-active-foreground: var(--vscode-list-activeSelectionForeground, var(--vscode-foreground));

  /* ═══ 亮色补漏:暗色专属值不许漏到浅底(2026-11-29 第十三轮) ═══

     前十二轮只给"看得见的按钮"补过回滚。这次把令牌层整体对了一遍:
     主题的 :root 覆盖了 62 个令牌,亮色块只回滚了 27 个 —— 剩下的
     **不是偏暗,是彻底反了**:

       菜单底      #2f2d29(深)   18 处使用
       权限卡底    #323029(深)   25 处使用(.permissionRequestContainer)
       描边        rgba(245,244,239,.15) = 白 15% → 白底上等于隐形  37 处
       列表 hover  rgba(245,244,239,.055) → 白底上等于没有          32 处
       链接        #7fb2f0 = 2.4:1                                 7 处
       警示强调    #e5a54b = 2.0:1                                25 处

     下面把**中性表面**交还宿主(clay 染色在浅底上会发脏),
     而**带强调语义**的(按钮/选中行/菜单选中/强调色)保留 clay 身份 ——
     浅色 IDE 不该把 IDE 蓝又请回来。同时把 clay 压深一档,
     白字才够 4.5:1(#c6613f 只有 4.05:1)。 */
  --app-tool-background: var(--vscode-editorWidget-background, #f3f1ec);
  --app-widget-border: var(--vscode-editorWidget-border, rgba(0, 0, 0, 0.09));
  --app-menu-background: var(--vscode-menu-background, #ffffff);
  --app-menu-foreground: var(--vscode-menu-foreground, #1f1f1f);
  --app-menu-border: var(--vscode-menu-border, rgba(0, 0, 0, 0.12));
  --app-input-secondary-background: var(--vscode-dropdown-background, #f6f6f6);
  --app-input-secondary-foreground: var(--vscode-input-foreground, #1f1f1f);
  --app-input-placeholder-foreground: var(--vscode-input-placeholderForeground, #6e6e6e);
  --app-input-active-border: rgba(198, 97, 63, 0.75);
  --app-list-hover-background: rgba(0, 0, 0, 0.045);
  --app-disabled-foreground: var(--vscode-disabledForeground, #a0a0a0);
  --app-link-foreground: var(--vscode-textLink-foreground, #0a66c2);
  --app-warning-accent: var(--vscode-editorWarning-foreground, #bf8803);
  --app-inline-code-foreground: #a8441f;
  --app-claude-slate: var(--vscode-editor-background, #ffffff);

  /* clay 身份保留,但压深一档:白字从 4.05:1 提到 4.8:1 */
  --app-claude-orange: #a8441f;
  --app-claude-clay-button-orange: #b1502f;
  --app-button-background: #b1502f;
  --app-button-hover-background: #a8462a;
  --app-accent-color: #b1502f;
  --app-list-active-background: #b1502f;
  --app-list-active-foreground: #ffffff;
  --app-menu-selection-background: #b1502f;
  --app-menu-selection-foreground: #ffffff;
  /* 导航选中项与列表选中项是同一个语义,不能一个蓝一个 clay */
  --app-nav-active-background: rgba(198, 97, 63, 0.14);
  --app-nav-active-foreground: var(--app-primary-foreground);
}

/* 权限模式的 plan 图标在浅底上直接用琥珀只有 2:1,单独压深。
   (--app-plan-mode-color 本身不动:它同时是发送按钮的**底色**,
    那里需要的是浅琥珀配深墨字,反过来压深就没法用了。) */
body.vscode-light .container_hc5dvw[data-permission-mode="plan"] .icon_hc5dvw,
body.vscode-high-contrast-light .container_hc5dvw[data-permission-mode="plan"] .icon_hc5dvw {
  color: #a06a12;
}

.userMessage_07S1Yg:hover {
  box-shadow: 0 4px 14px rgba(20, 50, 82, 0.45) !important;
}

.userMessage_07S1Yg ::selection,
.userMessage_07S1Yg::selection,
.userMessage_07S1Yg *::selection {
  background: rgba(59, 130, 246, 0.35) !important;
  color: #eff6ff !important;
}

/* ═══ 弹窗控件层:MCP / Hook / 插件等对话框里的实体按钮(2026-11-29 第七轮) ═══

   这些弹窗共用 Dialog 外壳(f3sAzg),内部按钮走 IHCQeQ / yumWmQ / EAFtCg 三组类。
   问题不在色相,而在"静止底色"和"悬停底色"来自两套互相矛盾的设计:

     .actionButton_IHCQeQ        { background: var(--app-input-secondary-background) }  ← 输入框亮色
     .actionButton_IHCQeQ:hover  { background: var(--app-list-hover-background) }       ← 5.5% 白叠加

   静止态是实心亮色(#323029),悬停态换成半透明叠加(在 #1e1d1b 上约合 #24231f) ——
   同一个按钮,鼠标一上去反而"变黑",像被按灭。列表行(.serverItem / .hookRow)
   与 scope 单选卡是同一个毛病(选中/悬停共用一条规则,选中态比未选中更暗)。

   这里按海拔重排,让悬停恒等于变亮:
     对话框面 #1e1d1b < 按钮 #2e2c28 < 按钮悬停 #3a3830
   列表行与表单输入保持 #323029 最亮 —— 它们是"可进入/可编辑"的主体,不该被按钮压过。 */

.actionButton_IHCQeQ,
.callbackUrlSubmit_IHCQeQ {
  background-color: #2e2c28;
}

.actionButton_IHCQeQ:hover:not(:disabled),
.callbackUrlSubmit_IHCQeQ:hover {
  background-color: #3a3830;
}

/* 列表行与单选卡:同样把"替换成叠加"改成"抬亮一档" */
.serverItem_IHCQeQ:hover,
.hookRow_EAFtCg:hover,
.scopeOption_IHCQeQ:hover,
.scopeOption_yumWmQ:hover {
  background-color: #3a3830;
}

/* scope 选中态:官方让它和 hover 共用一条规则,于是"选中"只是变暗 + 换边框色,
   两张卡并排时读不出选了哪个。选中给 clay 染色 + 强调边框,与已选中的语义对齐。 */
.scopeOption_IHCQeQ.scopeOptionSelected_IHCQeQ {
  background-color: rgba(198, 97, 63, 0.16);
  border-color: var(--app-claude-orange);
  box-shadow: inset 0 0 0 1px rgba(198, 97, 63, 0.45);
}

/* 危险按钮:官方硬编码 #c74e39 —— 一支给浅底设计的暗砖红,在暗色弹窗上文字
   只有 3.3:1、12% 底色几乎看不见。换成与 --app-error-foreground 同源的暖红。 */
.actionButton_IHCQeQ.dangerButton_IHCQeQ {
  color: #f0796a;
  background-color: rgba(240, 121, 106, 0.12);
  border-color: rgba(240, 121, 106, 0.42);
}

.actionButton_IHCQeQ.dangerButton_IHCQeQ:hover:not(:disabled) {
  background-color: rgba(240, 121, 106, 0.22);
}

/* 错误提示条同理:暗砖红文字压在 20% 同色底上,整块糊成一团 */
.errorMessage_IHCQeQ {
  color: #f5a294;
  background-color: rgba(240, 121, 106, 0.12);
  border-color: rgba(240, 121, 106, 0.45);
}

.toolAnnotation_IHCQeQ.destructive_IHCQeQ {
  color: #f5a294;
  background-color: rgba(240, 121, 106, 0.16);
}

/* ═══ 其余弹窗:同一族问题的补扫(2026-11-29 第八轮) ═══

   用上一轮的判定标准把 19 个弹窗全过了一遍,还剩四类没治:

   ① 同一条"实心 → 半透明"的悬停替换:SkillsDialog 的 .commandItem / .skillState
      (静止是 #323029 实心,悬停换成 5.5% 白叠加 ≈ #2a2927),以及两个浮层的
      关闭键(.closeButton_wkOfug / .previewCloseButton_vRjSkQ,静止是菜单面 #2f2d29)。
   ② 主按钮永远没有悬停反馈:官方把 :hover 写在 .primary 之前且特异性相同,
      被 clay 覆盖掉了 —— 鼠标上去一点变化都没有(yumWmQ / f3sAzg / p9b3Kg /
      GujgUQ / Eg8KCQ 五组)。
   ③ --app-warning-foreground 在官方映射里取的是 --vscode-menu-foreground,
      "警示"用的其实是正文色:重启提示、scope 警告、插件加载提示全成了灰白框。
   ④ 少数控件绕过令牌直写 var(--vscode-focusBorder)(IDE 蓝);Banner 的默认态
      还留着一句 border: .5px solid red。 */

/* ① 悬停恒等于"抬亮一档",与 MCP/Hook 那轮同一把尺子 */
.commandItem_HPzOag:hover,
.skillState_HPzOag:hover:not(:disabled),
.closeButton_wkOfug:hover,
.previewCloseButton_vRjSkQ:hover {
  background-color: #3a3830;
}

/* ② 主按钮补 hover;GujgUQ / Eg8KCQ 的次级按钮原本连 hover 都没有,一起补 */
.actionButton_yumWmQ.primary_yumWmQ:hover,
.button_GujgUQ.primary_GujgUQ:hover,
.fullWidthButton_Eg8KCQ.primary_Eg8KCQ:hover,
.primaryButton_f3sAzg:hover,
.primaryButton_p9b3Kg:hover {
  background-color: #d2714c;
}

.button_GujgUQ:not(.primary_GujgUQ):hover,
.fullWidthButton_Eg8KCQ:not(.primary_Eg8KCQ):hover {
  background-color: #3a3830;
}

/* ③ 警示语义:文字用琥珀,底色给同一支 10% 染色。
   官方那两个令牌一个指向菜单前景色、一个指向输入框底色,等于没有语义。 */
:root {
  --app-warning-foreground: #e5a54b;
  --app-warning-background: rgba(229, 165, 75, 0.10);
}

/* ④ 绕开令牌直写 IDE 蓝的聚焦环,统一收口到 clay 半透明 */
.ruleInput_0Reg3g:focus,
.message_07S1Yg[tabindex]:focus,
.pill_jamplw:focus-visible {
  outline-color: var(--app-input-active-border);
}

.worktreeInputField_djirOA:focus {
  border-color: var(--app-input-active-border);
}

.userMessageEditShell,
.userMessageEditTextarea:focus {
  border-color: var(--app-input-active-border) !important;
}

/* Banner 默认态:官方写的是 border: .5px solid red —— 字面量红,只有
   [data-color=error|warning] 才覆盖。正常态的那圈红边是遗留笔误。 */
.banner_88YE4g[data-color="normal"] {
  border-color: var(--app-primary-border-color);
}

/* ═══ 蓝色残余与大面积实底(2026-11-29 第九轮) ═══

   前八轮收的是"按钮跟 IDE 走"这条主线。这一轮是三种不同来源的残留:

   ① 令牌层还漏着三支蓝 ——
        --app-recording-foreground: var(--vscode-charts-blue, #3b82f6)
        --app-status-pending: #3b82f6                    (字面量)
        --app-banner-tint: #4a63af                       (字面量靛蓝)
      前两个是"状态色"漏口(录音中 / 等待中),第三个被三处复用:普通 banner、
      composer 上方的 band、以及远控 pill 的选中态。

   ② 硬编码 !important:用户消息行内编辑条的 "Save & Rerun" 直写
      var(--vscode-button-background) !important。主题层后注入,同特异性下能赢,
      但必须同样带 !important,且要想清楚该换成什么色(见下)。

   ③ 大面积实底:插件列表的 .pluginItemHighlighted 把整张三行卡片刷成 clay,
      白字 + 实底 = 里外两层信息全被高亮吞掉。 */

/* ① 录音态:官方拿 IDE 的 charts 蓝当前景,暗色主题里是一支荧光蓝,和 clay
   完全不搭。录音是"进行中的热状态",用暖红(#f0796a,与错误/危险同源)更合语义;
   药丸里的停止方块配深墨字,而不是白字(白字在 #f0796a 上只有 2.7:1)。
   顺带补 hover:官方让 recording 与 :hover 共用一条规则,鼠标上去毫无反馈。 */
:root {
  --app-recording-background: rgba(240, 121, 106, 0.14);
  --app-recording-foreground: #f0796a;
  /* 等待用户输入:原来是一颗 IDE 蓝点,在暖色会话列表里像"未读通知"。
     琥珀与已有的 warning 语义同源,也和它的呼吸动效对得上。 */
  --app-status-pending: #e5a54b;
  /* banner / band 的"中性提示"底色:靛蓝换成暖灰,不再给暖调画布加冷色雾。
     强调态(远控 pill)单独处理,不靠这支令牌。 */
  --app-banner-tint: #6b655c;
}

.micButton_cKsPxg.recording_cKsPxg:hover {
  background-color: rgba(240, 121, 106, 0.22);
}

.micButton_cKsPxg.recording_cKsPxg .micIconPuck_cKsPxg {
  color: #2a1512;
}

/* ② 用户消息行内编辑条:它坐在深蓝气泡(#143252)里,不是弹窗 —— 这里不该
   套 clay,否则深蓝底上会多出第三个色相。"Save & Rerun" 改钉气泡蓝的亮一档
   (#2a6fae,白字 5.3:1),与 --incipit-user-bubble-fg 同族;
   "Save in-place" 从 IDE 的蓝灰 secondary 换成"深蓝上的半透明亮蓝",
   文字跟着气泡浅蓝走。三个颜色都写死:气泡本身就不随 IDE 主题变。 */
.userMessageEditBtn.action {
  background-color: #2a6fae !important;
  color: #f2f8ff !important;
  border-color: rgba(137, 196, 255, 0.28) !important;
}

.userMessageEditBtn.action:hover {
  background-color: #3a80c0 !important;
}

.userMessageEditBtn.primary {
  background-color: rgba(137, 196, 255, 0.16) !important;
  color: #d6e9ff !important;
  border-color: rgba(137, 196, 255, 0.34) !important;
}

.userMessageEditBtn.primary:hover {
  background-color: rgba(137, 196, 255, 0.26) !important;
}

/* 次级按钮原本是 transparent + --app-secondary-foreground(中性灰),
   压在深蓝上发脏、也读不出"可点"。改成气泡浅蓝的 66%。 */
.userMessageEditBtn.secondary {
  color: #a9c9e6 !important;
}

.userMessageEditBtn.secondary:hover {
  background-color: rgba(137, 196, 255, 0.14) !important;
  color: #eaf4ff !important;
}

/* ③ 插件列表的"当前来源":官方刷整块 clay 实底 + 白字,一张三行卡片全被
   高亮吃掉;同一 source 的多行还会一起亮成一片。改成"染色 + clay 左边条",
   与 .scopeOption 选中态同一把尺子。 */
.pluginItem_yumWmQ.pluginItemHighlighted_yumWmQ {
  background-color: rgba(198, 97, 63, 0.14);
  border-color: rgba(198, 97, 63, 0.55);
  color: var(--app-primary-foreground);
  box-shadow: inset 3px 0 0 var(--app-claude-clay-button-orange);
}

/* ④ 远控 pill(连接中/已连接):官方实底取 --app-banner-tint,即 IDE 靛蓝。
   它是 composer 里唯一"已开启"的强提示,中性化会丢掉语义,所以单独钉 clay;
   banner 本体仍走上面的暖灰。
   实底用压深一档的 clay(#b1502f,与 ivory 4.8:1):这枚 pill 是 0.85em /
   400 字重,按正文标准要 4.5:1,而 #c6613f 只有 4.0(主按钮能过关是因为
   700 粗体 + 14px)。 */
.pillOn_jamplw {
  background: #b1502f;
  color: var(--app-claude-ivory);
}

/* 亮色 IDE 下录音药丸换成更深的红,停止方块的图标反过来配白字(4.9:1) */
body.vscode-light .micButton_cKsPxg.recording_cKsPxg .micIconPuck_cKsPxg,
body.vscode-high-contrast-light .micButton_cKsPxg.recording_cKsPxg .micIconPuck_cKsPxg {
  color: #ffffff;
}

/* ═══ 海拔结构:让层次不只靠色差,还靠光与影(只改几何/阴影,不写 --vscode-*) ═══ */

/* 顶栏:一条内凹窄带 —— 顶部微亮渐变当受光面,底部内阴影当接缝 */
.root_aqhumA .header_aqhumA {
  background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.03), rgba(255, 255, 255, 0) 100%);
  box-shadow: inset 0 -1px 0 rgba(0, 0, 0, 0.45);
}

/* 输入区:浮起。近距离硬影定形,远距离软影托起;聚焦环由官方 :focus-within 规则接管 */
.inputContainer_cKsPxg {
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.40),
    0 10px 28px -14px rgba(0, 0, 0, 0.70);
}

/* auto 模式聚焦环:官方规则把它绑到 var(--app-error-foreground),在暗色主题下
   就是 VS Code 的错误红 #f48771 —— 输入框常年挂一圈"报错"红边,是"不好看"的
   主要来源之一。改为官方琥珀警示色,提示性保留、报错感去掉;
   bypassPermissions(危险模式)仍保留红色,不削弱安全语义。 */
.inputContainer_cKsPxg[data-permission-mode="auto"]:focus-within {
  --focus-ring-color: var(--app-warning-accent);
}

/* plan 模式聚焦环:官方规则写的是 var(--vscode-focusBorder) —— 暗色主题里是 IDE
   蓝。这是整条链上最后一处"蓝色漏口",换成 clay(与官方 fallback 的
   --app-button-background 同源);发送键那枚琥珀胶囊才是 plan 的强标识,
   聚焦环不必抢戏。 */
.inputContainer_cKsPxg[data-permission-mode="plan"]:focus-within {
  --focus-ring-color: var(--app-button-background);
}

/* plan 模式发送键:琥珀底上必须配深墨字,白字对比只有 2:1 根本读不清。
   这里局部改写 --app-button-foreground,让按钮本体和它内部的 .sendIcon /
   .stopIcon(官方规则都取这个变量)一起变深,不必逐个子选择器覆盖。 */
.sendButton_gGYT1w[data-permission-mode="plan"] {
  --app-button-foreground: #241a0c;
  background-color: var(--app-plan-mode-color);
}

/* 代码块:内凹。发丝边 + 略大的圆角,与正文形成"井"的观感 */
.codeBlockWrapper_-a7MRw pre {
  border: 1px solid rgba(245, 244, 239, 0.07);
  border-radius: 8px;
}

/* 阅读栏宽度:此处**刻意留空** —— 官方几何原样保留,主题层不插手。
   官方原版:正文列 .turn_07S1Yg 与忙碌状态行 .spinnerRow_07S1Yg 都没有任何
   宽度限制(.messagesContainer 是 flex column,二者作为 flex item 默认 stretch
   → 自适应撑满内容盒);输入区三兄弟写死 max-width:680px 居中。
   这正是用户要的形态:"阅读栏随面板自适应变宽,输入框保持原来的 680px"。
   历史:十六轮我给正文列加 48rem(与输入框错位);十八轮我把 680 抽成变量 960
   并让输入框一起变宽 —— 两次都被用户否决,现已彻底回退,不再在此处写任何
   width / max-width / margin 覆盖。 */

/* 输入区是浮在滚动区之上的(position:absolute; bottom:16px),而官方只给滚动区
   留了 40px 下边距 —— 单行输入时浮层高约 95px,最后两行正文永远被压在输入框
   底下(用户看到的就是半截字)。这里把下边距抬到 7.5rem(120px):
   95px 浮层 + 25px 呼吸,滚到底时最后一行完整露出。scroll-padding 同步,
   避免键盘/跳转定位把目标行送到浮层后面。
   用 :has(.turn_*) 限定"确有对话时"才加高:空态(.emptyState_07S1Yg)是
   flex:1 + 居中的欢迎页,无条件加高会把整块 hero 顶起 40px。 */
.messagesContainer_07S1Yg:has(.turn_07S1Yg) {
  padding-bottom: 7.5rem;
  scroll-padding-bottom: 7.5rem;
}

/* 滚动条:收细成暖色胶囊,避免默认灰条把暖调打破 */
.messagesContainer_07S1Yg::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}

.messagesContainer_07S1Yg::-webkit-scrollbar-track {
  background: transparent;
}

.messagesContainer_07S1Yg::-webkit-scrollbar-thumb {
  background: rgba(245, 244, 239, 0.14);
  background-clip: content-box;
  border: 3px solid transparent;
  border-radius: 999px;
}

.messagesContainer_07S1Yg::-webkit-scrollbar-thumb:hover {
  background: rgba(245, 244, 239, 0.24);
  background-clip: content-box;
}

/* 亮色 IDE 下把上面那套"暗房打光"中性化:重投影在浅底上会脏,渐变会看不见 */
body.vscode-light .root_aqhumA .header_aqhumA,
body.vscode-high-contrast-light .root_aqhumA .header_aqhumA {
  background-image: none;
  box-shadow: none;
}

body.vscode-light .inputContainer_cKsPxg,
body.vscode-high-contrast-light .inputContainer_cKsPxg {
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

body.vscode-light .codeBlockWrapper_-a7MRw pre,
body.vscode-high-contrast-light .codeBlockWrapper_-a7MRw pre {
  border-color: rgba(0, 0, 0, 0.08);
}

/* chip 的选中态在浅底上要压深文字(clay #e8a184 在白底只有 1.9:1),
   淡染与边框也跟着减淡,否则一排 chip 会比正文还重 */
body.vscode-light .cds-chip[data-active="true"],
body.vscode-high-contrast-light .cds-chip[data-active="true"] {
  background: rgba(198, 97, 63, 0.10);
  border-color: rgba(198, 97, 63, 0.45);
  color: #a8441f;
}

body.vscode-light .cds-chip[data-active="true"]:hover,
body.vscode-high-contrast-light .cds-chip[data-active="true"]:hover {
  background: rgba(198, 97, 63, 0.16);
  color: #8d3818;
}

/* ═══ 按钮物理按压微挤压 + 450ms 弹簧回弹(纯动效) ═══ */
button:not(:disabled),
[role="button"]:not([aria-disabled="true"]) {
  transition:
    transform 450ms var(--cds-btn-spring),
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease,
    opacity 120ms ease;
}

button:not(:disabled):active,
[role="button"]:not([aria-disabled="true"]):active {
  transform: scale(0.975);
  transition: transform 60ms ease-out;
}

/* ═══ composer 小工具按钮:提示词增强 / 快速继续(2026-11-29 第十轮) ═══

   这两个按钮是后加的,只有内联样式、没有任何类规则,于是同时踩了两条全局
   规则的坑,用户看到的就是"增强按钮动画不对":

   ① 上面的按压挤压对 22px 图标按钮没有意义(0.975 只缩半像素),而回弹是
      450ms 的 spring。更糟的是增强按钮点击后**立刻 disabled**,:active 里
      的 :not(:disabled) 随即失效 —— transform 从 0.975 一路弹回 1,
      表现成"按下去陷住,再慢慢鼓起来"。这里把它从挤压规则里摘出来,
      只做颜色反馈。
   ② 增强中的 LoaderIcon 是一段 3/4 圆弧,但全仓没有任何旋转动画 ——
      静态缺口圆读起来是"加载失败",不是"正在增强"。补 0.85s 匀速旋转,
      并给按钮染一层陶土橙,让"正在改写提示词"这件事有进行时态。

   基础几何/颜色都搬进类里(原先两处内联样式逐字重复),这样 hover 与
   :disabled 才有落点;内联的 background:transparent 与 color 会把
   样式表里的悬停反馈全部挡掉,那才是"点了没反应"的底层原因。 */

@keyframes cds-enhance-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 减弱动态效果时,旋转换成透明度呼吸:静态弧线仍然读不出"进行中" */
@keyframes cds-enhance-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

button.composer-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  min-width: 22px;
  padding: 0 4px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--app-secondary-foreground);
  cursor: pointer;
  transform: none;
  transition: background-color 140ms ease, color 140ms ease, opacity 120ms ease;
}

/* 与 button:not(:disabled):active 同特异性(0,2,1),靠后取胜:不挤压 */
button.composer-action-btn:active {
  transform: none;
  transition: background-color 60ms ease;
}

/* 全宽行按钮(会话行/组头)同样豁免按压挤压(2026-11-29会话行点击失灵修复)。
   病因:全局 :active 的 scale(0.975) 会把整行宽(~300px)按钮的左右边缘各内缩约
   4px,mousedown 命中边缘后元素立即缩小,mouseup 时指针已落到按钮之外,click
   事件不派发 → 用户看到"偶尔点不动/要点两次才生效"。原版 bundle 无此规则,
   属定制动效引入的副作用。此处保留背景色反馈,只去掉几何变换,与全局规则
   同特异性(0,2,1)靠后取胜。 */
button.sessionItem_OOQiHg:active,
button.groupHeader_OOQiHg:active {
  transform: none;
  transition: background-color 60ms ease;
}

button.composer-action-btn:hover:not(:disabled) {
  background-color: var(--app-ghost-button-hover-background);
  color: var(--app-primary-foreground);
}

button.composer-action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 增强中:disabled 态不压暗(要能看清它在转),改由陶土橙表达"进行中"。
   特异性必须压过上面的 :disabled 规则(同为 0,2,1),所以带 button 前缀。 */
button.composer-enhance-btn[data-running="true"] {
  opacity: 1;
  color: var(--app-claude-orange);
  background-color: rgba(217, 119, 87, 0.12);
}

.composer-enhance-spinner {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  animation: cds-enhance-spin 0.85s linear infinite;
}

@media (prefers-reduced-motion: reduce) {
  .composer-enhance-spinner {
    animation: cds-enhance-pulse 1.6s ease-in-out infinite;
  }
}

/* stats 行里那枚"上下文占用"按钮同一族的毛病:只有内联样式,悬停毫无反馈
   (历史上写成 .context-meter-trigger:hover 的那份 composerStats.css 从未被 import,
    且类名早已与组件实际用的 .composer-stats-trigger 脱节 —— 该死代码已删除),
   同时被上面的按压挤压按住。内联 background:transparent 会把样式表里的
   悬停底色挡掉,所以这一条必须 !important。 */
button.composer-stats-trigger {
  transform: none;
  transition: background-color 140ms ease, color 140ms ease;
}

button.composer-stats-trigger:active {
  transform: none;
}

button.composer-stats-trigger:hover {
  background-color: var(--app-ghost-button-hover-background) !important;
}

/* ═══ 内联样式按钮的统一悬停(2026-11-29 第十一轮) ═══

   设置中心 / 文件变更条 / 模型编辑器里还有一批按钮:颜色全写在 JSX 的
   style 里,既没有类规则、也没有 onMouseEnter —— 鼠标上去零反馈,它们唯一
   "动效"就是上面那条全局按压挤压(22~28px 高的小按钮缩 0.975 只位移半像素,
   松手还要 450ms spring 才回位)。

   这里统一挂 .cds-inline-btn + .revert-item-btn,悬停用**内阴影覆盖**:
   背景写在 JSX 里,样式表改不动;inset box-shadow 是绘制阶段罩的一层膜,
   与底层是实底还是 transparent 无关,也不影响圆角和已有的外投影。
   颜色取 --app-ghost-button-hover-background,亮色 IDE 下自动换成宿主灰。 */
button.cds-inline-btn:hover:not(:disabled),
button.revert-item-btn:hover:not(:disabled),
[role="button"].cds-inline-btn:hover:not([aria-disabled="true"]) {
  box-shadow: inset 0 0 0 999px var(--app-ghost-button-hover-background);
}

button.cds-inline-btn:active:not(:disabled),
button.revert-item-btn:active:not(:disabled),
[role="button"].cds-inline-btn:active:not([aria-disabled="true"]) {
  box-shadow: inset 0 0 0 999px rgba(0, 0, 0, 0.10);
  transform: none;
}

/* ═══ 分段控件 / chip(2026-11-29 第十二轮) ═══

   MCP 添加服务器表单与 Hook 快捷填入用的是一排 div/span[role=button],
   官方给它们上的是 --vscode-badge-background(#2b313c 石板灰)和
   --vscode-button-background(#0e639c IDE 蓝),选中的那块是**实底**,
   未选中的是透明 —— 在暖色弹窗里两色都是冷色孤岛,而且整排没有 hover,
   用户无法判断哪些能点。

   这里改成和 .scopeOption_IHCQeQ 选中态同一把尺子:未选=透明、悬停=浮膜、
   选中=clay 淡染 + clay 边框 + 提亮文字。三种状态都靠背景/边框区分,
   不依赖整块实底,一排里多个 chip 同时存在也不会亮成一片。 */
.cds-chip {
  background: transparent;
  color: var(--app-secondary-foreground);
  border: 1px solid transparent;
  border-radius: 4px;
  cursor: pointer;
  user-select: none;
  transition:
    background-color 120ms ease-out,
    border-color 120ms ease-out,
    color 120ms ease-out;
}

.cds-chip:hover {
  background: var(--app-ghost-button-hover-background);
  color: var(--app-primary-foreground);
}

.cds-chip:active {
  background: rgba(0, 0, 0, 0.14);
  transform: none;
}

.cds-chip[data-active="true"] {
  background: rgba(198, 97, 63, 0.16);
  border-color: rgba(198, 97, 63, 0.55);
  color: #e8a184;
}

.cds-chip[data-active="true"]:hover {
  background: rgba(198, 97, 63, 0.24);
  color: #f2b69d;
}

/* ═══ 消息操作条 100ms 意图延迟显现 / 60ms 快出(纯动效) ═══ */
.assistantActions_07S1Yg {
  transition: opacity 60ms var(--cds-ease-snap) 0s, scale 60ms var(--cds-ease-snap) 0s;
  transform-origin: top;
}

.message_07S1Yg:hover .assistantActions_07S1Yg,
.assistantActions_07S1Yg:focus-within {
  transition: opacity 120ms var(--cds-ease-snap) 100ms, scale 120ms var(--cds-ease-snap) 100ms;
}

/* ═══ 消息滚动区 7 档非线性渐变羽化遮罩 + 稳定滚动条槽位(遮罩用黑色 Alpha,与主题无关) ═══ */
.messagesContainer_07S1Yg {
  scrollbar-gutter: stable;
  -webkit-mask-image: linear-gradient(
    to bottom,
    transparent,
    rgba(0, 0, 0, 0.15) 3px,
    rgba(0, 0, 0, 0.45) 7px,
    rgba(0, 0, 0, 0.80) 12px,
    #000 18px,
    #000 calc(100% - 28px),
    rgba(0, 0, 0, 0.80) calc(100% - 16px),
    rgba(0, 0, 0, 0.35) calc(100% - 6px),
    transparent
  );
  mask-image: linear-gradient(
    to bottom,
    transparent,
    rgba(0, 0, 0, 0.15) 3px,
    rgba(0, 0, 0, 0.45) 7px,
    rgba(0, 0, 0, 0.80) 12px,
    #000 18px,
    #000 calc(100% - 28px),
    rgba(0, 0, 0, 0.80) calc(100% - 16px),
    rgba(0, 0, 0, 0.35) calc(100% - 6px),
    transparent
  );
}

/* ═══ 输入框与折叠卡过渡(仅动效,色值交还官方 CDS) ═══ */
/* 输入框聚焦过渡:类名是 _cKsPxg(旧版 _07S1Yg 已失效,规则曾长期空转) */
.inputContainer_cKsPxg {
  transition: box-shadow 180ms ease, border-color 180ms ease !important;
}

.collapsibleToolCallsHeader_-a3Vgw {
  border-radius: 6px;
  transition: background-color 140ms ease;
}

/* ═══ 思考块呼吸三点波浪(纯动效,颜色继承官方 clay) ═══ */
@keyframes cds-quiet-dot-jump {
  0%, 60%, 100% {
    transform: translateY(0);
    opacity: 0.35;
  }
  30% {
    transform: translateY(-2.5px);
    opacity: 1;
  }
}

.cds-thinking-dots {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-right: 4px;
}

.cds-thinking-dots > span {
  width: 3.5px;
  height: 3.5px;
  border-radius: 999px;
  background-color: var(--app-status-pending, #d97757);
  animation: cds-quiet-dot-jump 1.9s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

.cds-thinking-dots > span:nth-child(2) {
  animation-delay: 0.15s;
}

.cds-thinking-dots > span:nth-child(3) {
  animation-delay: 0.3s;
}

.thinking_aHyQPQ.thinkingV2_aHyQPQ {
  border-radius: 10px;
  padding: 4px 8px;
  border: 1px solid transparent;
  transition: background-color 160ms ease, border-color 160ms ease;
}

.thinkingToggle_aHyQPQ {
  transition: transform 200ms cubic-bezier(0.19, 1, 0.22, 1);
}

@media (prefers-reduced-motion: reduce) {
  .cds-thinking-dots > span {
    animation: none !important;
    opacity: 0.85;
  }
  button:not(:disabled),
  [role="button"]:not([aria-disabled="true"]) {
    transition: none !important;
  }
}
`;

export const OBSIDIAN_GOLD_ENHANCEMENTS_CSS = /* css */ `
/* 窄容器溢出防线(结构,非配色) */
.chatContainer_07S1Yg {
  container-type: inline-size;
  container-name: cds-shell;
  min-width: 0;
}

/* 窄容器溢出防线(结构,非配色)
   注意:.messagesContainer_07S1Yg 才是消息滚动容器的真实类名(见 styles.ts)。
   早先这里写成 .messages_07S1Yg —— 那个类在官方 index.css 与源码里都不存在,
   于是这条防线一直空转;而官方给容器的是 overflow-x:hidden,超出宽度的内容
   是被裁掉而不是被兜住。 */
.messagesContainer_07S1Yg,
.message_07S1Yg,
.toolBody_ZUQaOA,
.diffEditorWrapper_s6OFow {
  min-width: 0;
  max-width: 100%;
}

.messagesContainer_07S1Yg pre,
.toolBody_ZUQaOA pre,
[class*="codeBlockWrapper"] pre {
  max-width: 100%;
  overflow-x: auto !important;
}

/* 原生 Scroll-Driven 滚动羽化遮罩(静止/首尾自动归零,不误伤第一行) */
@keyframes cds-scroll-fade-top-anim {
  from { --cds-scroll-fade-top: 0px; }
  to { --cds-scroll-fade-top: 22px; }
}

@keyframes cds-scroll-fade-bottom-anim {
  from { --cds-scroll-fade-bottom: 22px; }
  to { --cds-scroll-fade-bottom: 0px; }
}

@supports (animation-timeline: scroll()) {
  .messagesContainer_07S1Yg {
    -webkit-mask-image: linear-gradient(
      to bottom,
      transparent 0px,
      rgba(0, 0, 0, 0.22) calc(var(--cds-scroll-fade-top) * 0.25),
      rgba(0, 0, 0, 0.72) calc(var(--cds-scroll-fade-top) * 0.65),
      #000 var(--cds-scroll-fade-top),
      #000 calc(100% - var(--cds-scroll-fade-bottom)),
      rgba(0, 0, 0, 0.72) calc(100% - var(--cds-scroll-fade-bottom) * 0.65),
      rgba(0, 0, 0, 0.22) calc(100% - var(--cds-scroll-fade-bottom) * 0.25),
      transparent 100%
    ) !important;
    mask-image: linear-gradient(
      to bottom,
      transparent 0px,
      rgba(0, 0, 0, 0.22) calc(var(--cds-scroll-fade-top) * 0.25),
      rgba(0, 0, 0, 0.72) calc(var(--cds-scroll-fade-top) * 0.65),
      #000 var(--cds-scroll-fade-top),
      #000 calc(100% - var(--cds-scroll-fade-bottom)),
      rgba(0, 0, 0, 0.72) calc(100% - var(--cds-scroll-fade-bottom) * 0.65),
      rgba(0, 0, 0, 0.22) calc(100% - var(--cds-scroll-fade-bottom) * 0.25),
      transparent 100%
    ) !important;
    animation:
      cds-scroll-fade-top-anim both linear,
      cds-scroll-fade-bottom-anim both linear;
    animation-timeline: scroll(self y), scroll(self y);
    animation-range: 0px 40px, calc(100% - 40px) 100%;
  }
}

/* 等宽数字防水平抖动 */
.cds-num-tabular,
.cds-stats-row,
.sessionTime_OOQiHg,
.todoList_xheXVQ,
.shortcutNum_qlaBag,
.shortcutNum_Krs1lQ {
  font-variant-numeric: tabular-nums;
}

/* 窄容器适配挂在外层 .chatContainer_07S1Yg,不污染 fPt.tsx 的 ResizeObserver */
@container cds-shell (max-width: 380px) {
  .messagesContainer_07S1Yg {
    padding-left: 12px;
    padding-right: 12px;
  }
  .cds-stats-row {
    gap: 8px !important;
    flex-wrap: wrap !important;
  }
  .cds-fwc-card,
  .cds-fwc-notice {
    margin-left: 8px !important;
    margin-right: 8px !important;
  }
}

/* 手风琴内容高度过渡(结构与动效,非配色) */
details {
  interpolate-size: allow-keywords;
}

details::details-content {
  transition:
    block-size 200ms cubic-bezier(0.19, 1, 0.22, 1),
    content-visibility 200ms allow-discrete,
    opacity 180ms ease;
}

details:not([open])::details-content {
  block-size: 0;
  opacity: 0;
  overflow: hidden;
}

details[open]::details-content {
  block-size: auto;
  opacity: 1;
}

/* 会话项与图标按钮的过渡(仅动效,色值交还官方) */
.sessionItem_OOQiHg {
  border-radius: 8px;
  transition: background-color 0.14s ease, box-shadow 0.16s ease, transform 0.16s var(--cds-ease-out-expo);
}

.sessionActions_OOQiHg {
  transition: opacity 0.14s ease;
  transition-delay: 80ms;
}

.tab_OOQiHg {
  border-radius: 6px;
  transition: color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.iconButton_YKLzCw {
  border-radius: 6px;
  transition: background-color 0.14s ease, color 0.14s ease, transform 0.18s var(--cds-motion-spring);
}

.iconButton_YKLzCw:active:not(:disabled) {
  transform: scale(0.94);
}

.copyButton_Eg8KCQ {
  border-radius: 6px;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.18s var(--cds-motion-spring);
}

.copyButton_Eg8KCQ:active {
  transform: scale(0.94);
  opacity: 0.85;
}

/* 状态指示灯呼吸/脉冲(纯动效) */
@keyframes cds-dot-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

@keyframes cds-clay-breathe {
  0%, 100% { transform: scale(0.88); filter: brightness(0.95); }
  50% { transform: scale(1); filter: brightness(1.08); }
}

.statusDotRunning_BIoFGQ {
  animation: cds-dot-blink 1.2s ease-in-out infinite;
}

.statusDotWaiting_BIoFGQ {
  animation: cds-clay-breathe 3s ease-in-out infinite;
}

/* 内联消息编辑框:结构留,色值交还官方 */
.userMessageEditShell {
  border-radius: 12px !important;
  transition: border-color 0.15s ease, box-shadow 0.15s ease !important;
}

.userMessageEditTextarea {
  border-radius: 8px !important;
  padding: 8px 10px !important;
}

.userMessageEditTextarea:focus {
  outline: none !important;
}

.userMessageEditBtn.secondary,
.userMessageEditBtn.primary,
.userMessageEditBtn.action {
  border-radius: 6px !important;
}

/* 弹出菜单项圆角与 @提及芯片(结构) */
.menuItem_TeD6xA,
.menuItem_Lu5mZA,
[class*="menuItem_"] {
  border-radius: 6px;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.inputMentionChip_cKsPxg,
.mentionChip_uq5aLg {
  border-radius: 5px;
  font-weight: 500;
}

/* 减弱动态效果兜底 */
@media (prefers-reduced-motion: reduce) {
  .cds-thinking-dots span,
  .timelineMessage_07S1Yg.dotProgress_07S1Yg:before,
  .statusDotRunning_BIoFGQ,
  .statusDotWaiting_BIoFGQ {
    animation: none !important;
  }
  details::details-content {
    transition: none !important;
  }
  .timelineMessage_07S1Yg.dotProgress_07S1Yg:before {
    opacity: 1 !important;
  }
}

body.vscode-reduce-motion *,
[data-reduce-motion="true"] * {
  animation-duration: 0.001ms !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0.001ms !important;
}
`;

export function installObsidianGoldTheme(doc: Document = document): void {
  try {
    if (!doc || !doc.head) return;
    const id = "claude-obsidian-gold-theme";
    if (doc.getElementById(id)) return;
    const style = doc.createElement("style");
    style.id = id;
    // 工具卡增强 CSS(toolCardEnhance)与主题同层注入;JS 侧委托交互另装
    style.textContent =
      `${THEME_OVERRIDES_CSS}\n${OBSIDIAN_GOLD_ENHANCEMENTS_CSS}\n${TOOL_CARD_ENHANCE_CSS}\n${SESSION_DRAG_FIX_CSS}`;
    doc.head.appendChild(style);
    installToolCardEnhancements(doc);
    installSessionDragFix(doc);
  } catch {
    /* 非 DOM 或只读环境静默 */
  }
}
