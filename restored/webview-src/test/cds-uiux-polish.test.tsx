import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import {
  OBSIDIAN_GOLD_ENHANCEMENTS_CSS,
  installObsidianGoldTheme,
} from "../obsidian-gold-theme";
import { enhanceToolCards } from "../toolCardEnhance";
import { installSessionDragFix } from "../sessionDragFix";
import { ComposerStatsRow } from "../components/composerStats/ComposerStatsRow";
import { ComposerContextMeter } from "../components/composerStats/ComposerContextMeter";
import { ComposerEnhanceButton } from "../components/composerStats/ComposerEnhanceButton";
import { ThinkingBlock } from "../components/ThinkingBlock";
import { FilesWithChangesBar } from "../components/FilesWithChangesBar";

function withDom<T>(fn: (ctx: { win: JSDOM["window"]; doc: Document; container: HTMLElement }) => T | Promise<T>): Promise<T> {
  const dom = new JSDOM("<!DOCTYPE html><html><head></head><body><div id='app'></div></body></html>", {
    url: "http://localhost/",
  });
  const win = dom.window;
  const doc = win.document;
  const container = doc.getElementById("app") as HTMLElement;

  const saved = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    navigator: (globalThis as any).navigator,
    HTMLElement: (globalThis as any).HTMLElement,
    Node: (globalThis as any).Node,
    Event: (globalThis as any).Event,
    KeyboardEvent: (globalThis as any).KeyboardEvent,
    MouseEvent: (globalThis as any).MouseEvent,
    localStorage: (globalThis as any).localStorage,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as any).IS_REACT_ACT_ENVIRONMENT,
  };

  Object.assign(globalThis, {
    window: win,
    document: doc,
    HTMLElement: win.HTMLElement,
    Node: win.Node,
    Event: win.Event,
    KeyboardEvent: win.KeyboardEvent,
    MouseEvent: win.MouseEvent,
    localStorage: win.localStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  return Promise.resolve()
    .then(() => fn({ win, doc, container }))
    .finally(() => {
      for (const [key, val] of Object.entries(saved)) {
        if (val === undefined) {
          delete (globalThis as any)[key];
        } else {
          (globalThis as any)[key] = val;
        }
      }
      dom.window.close();
    });
}

test("installObsidianGoldTheme: 注入样式幂等、回归官方配色(无金色覆盖)、保留用户气泡定制", async () => {
  await withDom(({ doc }) => {
    installObsidianGoldTheme(doc);
    installObsidianGoldTheme(doc);
    const styles = doc.querySelectorAll("#claude-obsidian-gold-theme");
    assert.equal(styles.length, 1, "只应注入单个主题 style 标签");

    const css = styles[0].textContent || "";
    // 2026-11-29 契约变更:黑曜金覆盖层退回官方 CDS 配色,不得再出现金色/黑曜石硬覆盖。
    assert.ok(!css.includes("#d4af37"), "不得残留香槟金 clay 覆盖");
    assert.ok(!css.includes("#c9a24d"), "不得残留香槟金 brand 覆盖");
    assert.ok(!css.includes("#0d0e11"), "不得残留黑曜石底色覆盖");
    // 只允许"读取"--vscode-*,不允许向其赋值(赋值等于劫持 IDE 主题,黑曜金的老毛病)
    assert.ok(!/--vscode-[a-zA-Z-]+\s*:/.test(css), "不得向 IDE 的 --vscode-* 变量赋值");
    assert.ok(!css.includes("--brand:"), "不得再覆盖品牌色令牌");

    // 用户气泡定制必须保留:本体是 --incipit-user-bubble-* 三个变量,
    // 只留边框是不够的(底色会退回 rgba(0,119,255,.20) 的淡雾,暗色下看不见)。
    assert.ok(css.includes("--incipit-user-bubble-bg: #143252"), "用户气泡深蓝实底应保留");
    assert.ok(css.includes("--incipit-user-bubble-fg: #89c4ff"), "用户气泡亮蓝正文应保留");
    assert.ok(css.includes("rgba(59, 130, 246, 0.35)"), "用户气泡蓝调选区应保留");

    // 暗色暖调:覆盖 --app-* 抽象层,沿用官方陶土色系,不引入第三种品牌色。
    // 2026-11-29 三次迭代:单值 #262624 糊成一片 → 五级海拔 → 再压深画布拉开对比。
    assert.ok(css.includes("--app-primary-background: #1e1d1b"), "画布应为压深的暖黑地面");
    assert.ok(css.includes("--app-tool-background: #2e2c28"), "卡片应比画布高一级");
    assert.ok(css.includes("--app-code-background: #151412"), "代码井应比画布低一级");
    assert.ok(css.includes("--app-input-background: #323029"), "输入区应浮在画布之上");
    assert.ok(css.includes("--app-claude-orange: #d97757"), "强调色应为官方陶土橙");
    assert.ok(css.includes("body.vscode-light"), "亮色 IDE 下应把抽象层交还宿主");
    assert.ok(
      !/--cds-content-max/.test(css.replace(/\/\*[\s\S]*?\*\//g, "")),
      "阅读栏宽度已回退官方原版(正文自适应 / 输入框 680px),不得留半吊子宽度变量",
    );

    // 2026-11-29 五轮契约:弹窗/菜单里的按钮必须钉在 clay,不得跟随 IDE 蓝。
    // index.css 里 --app-button-background 原本直接绑 --vscode-button-background,
    // 权限确认弹窗的选中项、modal 的 primaryButton、checkbox/radio 全变成 IDE 蓝。
    assert.ok(css.includes("--app-button-background: #c6613f"), "弹窗主按钮应为官方 clay");
    assert.ok(css.includes("--app-button-foreground: #ffffff"), "clay 按钮文字应为白");
    assert.ok(css.includes("--app-button-hover-background: #d2714c"), "按钮 hover 应提亮一档");
    assert.ok(css.includes("--app-ghost-button-hover-background: rgba(245, 244, 239, 0.09)"), "ghost hover 应用暖白而非 IDE 灰");
    assert.ok(css.includes("--app-transparent-inner-border: rgba(245, 244, 239, 0.14)"), "弹窗选项行的内发丝边应可见");
    assert.ok(css.includes("--app-transparent-inner-border: rgba(0, 0, 0, 0.07)"), "亮色 IDE 下发丝边应换回深色");
    // 校验收缩到"真实声明":注释里会引用原 index.css 那一行作为病因说明,不能误判。
    const cssNoComment = css.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/--app-button-background:\s*var\(--vscode-/.test(cssNoComment), "按钮底色不得回落 IDE 变量");

    // 2026-11-29 六轮契约:plan 模式发送键必须与默认发送键区分开。
    // 默认发送键是 clay #c6613f,plan 曾一度取 #d97757 —— 只差一档明度,模式标识等于消失。
    assert.ok(css.includes("--app-plan-mode-color: #e5a54b"), "plan 模式应用琥珀色,与默认 clay 发送键拉开色相");
    assert.ok(!/--app-plan-mode-color:\s*#d97757/.test(cssNoComment), "plan 模式不得与 accent 陶土橙同色");
    assert.ok(css.includes('.sendButton_gGYT1w[data-permission-mode="plan"]'), "plan 发送键应有独立规则");
    assert.ok(css.includes("--app-button-foreground: #241a0c"), "琥珀底应配深墨字,白字对比只有 2:1");
    assert.ok(
      !/--focus-ring-color:\s*var\(--vscode-focusBorder/.test(cssNoComment),
      "plan 模式聚焦环不得再取 IDE 蓝",
    );

    // 输入浮层是 position:absolute 压在滚动区上的,官方只留 40px 下边距 → 最后一行被截断。
    assert.ok(css.includes("padding-bottom: 7.5rem"), "滚动区应给输入浮层留出净空");
    assert.ok(css.includes("scroll-padding-bottom: 7.5rem"), "滚动定位也要避开浮层");

    // 2026-11-29 七轮契约:MCP/Hook 弹窗的实体按钮不得"悬停变暗"。
    // 官方 .actionButton_IHCQeQ 静止 = 输入框亮色 #323029,悬停 = 5.5% 白叠加 → 反而更暗。
    assert.ok(css.includes("background-color: #2e2c28"), "弹窗按钮应落在对话框与列表行之间");
    assert.ok(css.includes("background-color: #3a3830"), "按钮/列表行悬停必须变亮而非变暗");
    assert.ok(
      css.includes(".scopeOption_IHCQeQ.scopeOptionSelected_IHCQeQ"),
      "scope 选中态不得与 hover 共用规则",
    );
    assert.ok(css.includes(".actionButton_IHCQeQ.dangerButton_IHCQeQ"), "危险按钮应重钉暖红");
    assert.ok(css.includes("--app-error-foreground: #f0796a"), "错误色应统一到暖红");
    assert.ok(!cssNoComment.includes("#c74e39"), "不得沿用为浅底设计的暗砖红 #c74e39");

    // 2026-11-29 八轮契约:其余弹窗的同类问题(全量复查 19 个弹窗后收敛的清单)。
    // ① SkillsDialog 的行/按钮与两个浮层关闭键仍是"实心→半透明"的悬停替换
    assert.ok(css.includes(".commandItem_HPzOag:hover"), "技能列表行的悬停也应抬亮");
    assert.ok(css.includes(".skillState_HPzOag:hover:not(:disabled)"), "技能开关按钮的悬停也应抬亮");
    assert.ok(css.includes(".closeButton_wkOfug:hover"), "浮层关闭键的悬停也应抬亮");
    assert.ok(css.includes(".previewCloseButton_vRjSkQ:hover"), "预览关闭键的悬停也应抬亮");
    // ② 主按钮的 hover 被同特异性的 .primary 盖掉,五组按钮都没反馈
    assert.ok(css.includes(".primaryButton_f3sAzg:hover"), "Dialog 主按钮应有悬停反馈");
    assert.ok(css.includes(".primaryButton_p9b3Kg:hover"), "Feedback 主按钮应有悬停反馈");
    assert.ok(css.includes(".actionButton_yumWmQ.primary_yumWmQ:hover"), "插件弹窗主按钮应有悬停反馈");
    assert.ok(css.includes(".button_GujgUQ.primary_GujgUQ:hover"), "登录弹窗主按钮应有悬停反馈");
    // ③ 警示色原本取 --vscode-menu-foreground,等于没有警示语义
    assert.ok(css.includes("--app-warning-foreground: #e5a54b"), "警示文字应为琥珀");
    assert.ok(css.includes("--app-warning-background: rgba(229, 165, 75, 0.10)"), "警示底色应有同源染色");
    // ④ 绕过令牌直写 IDE 蓝色的聚焦环必须收口
    assert.ok(css.includes(".worktreeInputField_djirOA:focus"), "worktree 输入框聚焦不得取 IDE 蓝");
    assert.ok(css.includes(".ruleInput_0Reg3g:focus"), "权限规则输入框聚焦不得取 IDE 蓝");
    assert.ok(css.includes('.banner_88YE4g[data-color="normal"]'), "Banner 默认态不得留字面量红边");
    // 努力度滑条填充原本借 IDE 的 inputOption-activeBorder(蓝)
    assert.ok(css.includes("--app-effort-fill-color: var(--app-claude-orange)"), "滑条填充应为陶土橙而非 IDE 蓝");

    // 2026-11-29 九轮契约:令牌层剩余的蓝 + 大面积实底 + 深蓝气泡上的串色。
    // ① 录音态取 --vscode-charts-blue,等待态是字面量 #3b82f6
    assert.ok(css.includes("--app-recording-foreground: #f0796a"), "录音态应为暖红而非 IDE charts 蓝");
    assert.ok(!/--app-recording-foreground:\s*var\(--vscode-charts-/.test(cssNoComment), "录音态不得回落 IDE charts 蓝");
    assert.ok(css.includes("--app-recording-foreground: #c4442c"), "亮色 IDE 下录音红需压深到可读");
    assert.ok(css.includes("--app-status-pending: #e5a54b"), "等待中的状态点应为琥珀而非 IDE 蓝");
    assert.ok(!/--app-status-pending:\s*#3b82f6/.test(cssNoComment), "状态点不得沿用字面量蓝");
    // ② banner/band 的中性底色与远控 pill 的强调态必须拆开
    assert.ok(css.includes("--app-banner-tint: #6b655c"), "banner 中性底色应为暖灰而非靛蓝");
    assert.ok(css.includes("background: #b1502f"), "远控 pill 应为压深一档的 clay,保证 4.5:1");
    assert.ok(
      !/\.pillOn_jamplw\s*{[^}]*var\(--app-banner-tint\)/.test(cssNoComment),
      "远控 pill 不得再复用 banner 的中性底色",
    );
    // ③ 行内编辑条坐在深蓝气泡上:主操作取气泡蓝,不能套 clay
    assert.ok(css.includes(".userMessageEditBtn.action"), "行内编辑条主按钮应有独立规则");
    assert.ok(css.includes("background-color: #2a6fae !important"), "Save & Rerun 应钉气泡蓝并压过 index.css 的 !important");
    assert.ok(css.includes("background-color: #3a80c0 !important"), "Save & Rerun 悬停应提亮一档");
    assert.ok(
      !/\.userMessageEditBtn\.action\s*{[^}]*var\(--vscode-button-/.test(cssNoComment),
      "行内编辑条不得回落 IDE 按钮色",
    );
    assert.ok(css.includes(".userMessageEditBtn.secondary:hover"), "次级按钮应有悬停反馈");
    // ④ 插件"当前来源"整块实底:改为染色 + 左边条
    assert.ok(css.includes(".pluginItem_yumWmQ.pluginItemHighlighted_yumWmQ"), "插件高亮行应有独立规则");
    assert.ok(!cssNoComment.includes("background-color: var(--app-list-active-background)"), "高亮卡片不得刷整块 clay 实底");

    // 2026-11-29 十轮契约:提示词增强按钮的"加载中"必须真的在转。
    // 之前只有一段 3/4 圆弧、没有任何旋转 → 静态缺口圆,读作"加载失败"。
    assert.ok(css.includes("@keyframes cds-enhance-spin"), "增强 spinner 应有旋转关键帧");
    assert.ok(css.includes(".composer-enhance-spinner"), "spinner 应挂独立类名");
    assert.ok(css.includes("animation: cds-enhance-spin 0.85s linear infinite"), "spinner 应匀速无限旋转");
    assert.ok(css.includes('button.composer-enhance-btn[data-running="true"]'), "增强中应有进行时态样式");
    assert.ok(css.includes("@keyframes cds-enhance-pulse"), "减弱动效时应退化为透明度呼吸");
    // 22px 图标按钮不该吃全局按压挤压(点击后立刻 disabled 会让 450ms spring 卡住回弹)
    assert.ok(css.includes("button.composer-action-btn:active"), "小工具按钮应脱离全局按压挤压");
    assert.ok(/button\.composer-action-btn\s*{[^}]*transform: none/s.test(cssNoComment), "小工具按钮不得再被缩放");

    // 2026-11-29 十一轮契约:内联样式的按钮族(设置中心 / 文件变更条 / 供应商设置)。
    // 这些组件把颜色写死在 JSX 的 style 里,主题层的类规则够不着 —— 它们直读
    // --vscode-button-background 就等于绕过 --app-* 抽象层,前几轮对弹窗的收口
    // 对它们完全无效,实际表现是"IDE 蓝按钮"照旧。
    assert.ok(css.includes("--app-secondary-button-background: #2e2c28"), "次级按钮需补一档暖实底");
    assert.ok(css.includes("--app-secondary-button-hover-background: #3a3830"), "次级按钮悬停应提亮一档");
    assert.ok(css.includes("--app-secondary-button-background: var(--vscode-button-secondaryBackground)"), "亮色 IDE 下次级按钮交还宿主");
    assert.ok(css.includes("--app-nav-active-background: rgba(198, 97, 63, 0.16)"), "导航选中项用染色而非实底");
    assert.ok(css.includes("--app-nav-active-foreground: var(--vscode-list-activeSelectionForeground"), "亮色下导航文字跟随宿主选中前景");
    // 无类规则的按钮:统一挂 .cds-inline-btn,悬停用内阴影覆盖(JSX 背景改不动)
    assert.ok(css.includes("button.cds-inline-btn:hover:not(:disabled)"), "内联按钮应有悬停反馈");
    assert.ok(css.includes("inset 0 0 0 999px"), "悬停用内阴影覆盖,与底层实底/透明无关");
    assert.ok(/button\.cds-inline-btn:active:not\(:disabled\)[^{]*{[^}]*transform: none/s.test(cssNoComment), "内联小按钮不做挤压");
    assert.ok(css.includes("button.composer-stats-trigger:hover"), "上下文环按钮应有悬停反馈");
    // 全宽行按钮(会话行/组头)必须豁免按压缩放:全行 ~300px 的 scale(0.975) 会让
    // 边缘内缩数像素,mousedown 命中边缘后 mouseup 落到按钮外 → click 丢失(点不动)。
    assert.ok(css.includes("button.sessionItem_OOQiHg:active"), "会话行应脱离全局按压挤压");
    assert.ok(css.includes("button.groupHeader_OOQiHg:active"), "分组头应脱离全局按压挤压");
    assert.ok(
      /button\.sessionItem_OOQiHg:active,\s*button\.groupHeader_OOQiHg:active\s*{[^}]*transform: none/s.test(cssNoComment),
      "全宽行按钮不得被缩放,否则边缘点击会丢 click",
    );

    assert.ok(css.includes("@property --cds-scroll-fade-top"));
    assert.ok(css.includes("@property --cds-scroll-fade-bottom"));
    assert.ok(OBSIDIAN_GOLD_ENHANCEMENTS_CSS.includes("@supports (animation-timeline: scroll())"));
    assert.ok(OBSIDIAN_GOLD_ENHANCEMENTS_CSS.includes("animation-timeline: scroll(self y)"));

    // 窄容器适配挂在外层 .chatContainer_07S1Yg，不得污染 fPt.tsx 的 .inputFooter_gGYT1w ResizeObserver
    assert.ok(OBSIDIAN_GOLD_ENHANCEMENTS_CSS.includes("@container cds-shell (max-width: 380px)"));
    assert.ok(!OBSIDIAN_GOLD_ENHANCEMENTS_CSS.includes(".inputFooter_gGYT1w"));

    // 完整减弱动态效果覆盖
    assert.ok(OBSIDIAN_GOLD_ENHANCEMENTS_CSS.includes(".timelineMessage_07S1Yg.dotProgress_07S1Yg:before"));
    assert.ok(OBSIDIAN_GOLD_ENHANCEMENTS_CSS.includes("body.vscode-reduce-motion *"));
    assert.ok(OBSIDIAN_GOLD_ENHANCEMENTS_CSS.includes('[data-reduce-motion="true"] *'));
  });
});

test("ComposerEnhanceButton: 增强中切到旋转 spinner 并暴露进行时状态", async () => {
  // 静止态:星芒图标 + 类名,不应出现 spinner 容器
  const idle = renderToStaticMarkup(
    React.createElement(ComposerEnhanceButton, {
      draftText: "fix the auth test",
      onEnhance: async () => "improved",
    }),
  );
  assert.ok(idle.includes("composer-enhance-btn"), "应有增强按钮类名");
  assert.ok(!idle.includes("composer-enhance-spinner"), "静止态不应渲染 spinner");

  await withDom(async ({ container }) => {
    const root = createRoot(container);
    let resolveEnhance: (v: string | null) => void = () => {};
    const pending = new Promise<string | null>((res) => {
      resolveEnhance = res;
    });
    let received = "";
    try {
      await act(async () => {
        root.render(
          React.createElement(ComposerEnhanceButton, {
            draftText: "fix the auth test",
            onEnhance: () => pending,
            onReplaceDraft: (text: string) => {
              received = text;
            },
          }),
        );
      });

      const btn = container.querySelector("button.composer-enhance-btn") as HTMLButtonElement;
      assert.ok(btn, "应渲染增强按钮");

      await act(async () => {
        btn.click();
      });

      assert.equal(btn.getAttribute("data-running"), "true", "增强中应打上进行时标记");
      assert.equal(btn.getAttribute("aria-busy"), "true", "增强中应暴露 aria-busy");
      assert.ok(btn.querySelector(".composer-enhance-spinner"), "增强中应渲染旋转容器");
      assert.equal(btn.disabled, true, "增强中应禁用重复点击");

      await act(async () => {
        resolveEnhance("improved");
      });

      assert.equal(btn.getAttribute("data-running"), null, "完成后应摘掉进行时标记");
      assert.ok(!btn.querySelector(".composer-enhance-spinner"), "完成后应回到星芒图标");
      assert.equal(btn.disabled, false, "完成后应恢复可点");
      assert.equal(received, "improved", "增强结果应回填草稿");
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

test("ComposerStatsRow & ComposerContextMeter: 阈值配色、Escape 关闭浮层与 tabular-nums", async () => {
  // 阈值配色检查（SSR 快速验证）
  const normalHtml = renderToStaticMarkup(
    React.createElement(ComposerContextMeter, { usedTokens: 40_000, contextWindow: 100_000 }),
  );
  assert.ok(normalHtml.includes("var(--app-claude-orange"), "40% 应走 --app 层(陶土橙),不再直取 IDE 的 progressBar 蓝");
  assert.ok(normalHtml.includes('stroke="var(--app-claude-orange'), "环的描边必须首选 --app 层");

  const warnHtml = renderToStaticMarkup(
    React.createElement(ComposerContextMeter, { usedTokens: 80_000, contextWindow: 100_000 }),
  );
  assert.ok(warnHtml.includes("var(--app-warning-accent"), "80% 应使用暖琥珀警告色");

  const dangerHtml = renderToStaticMarkup(
    React.createElement(ComposerContextMeter, { usedTokens: 95_000, contextWindow: 100_000 }),
  );
  assert.ok(dangerHtml.includes("var(--app-error-foreground"), "95% 应使用暖红高危色");

  const statsHtml = renderToStaticMarkup(
    React.createElement(ComposerStatsRow, {
      tps: 64.2,
      cacheReadTokens: 40_000,
      inputTokens: 80_000,
      totalTokens: 80_000,
      contextWindow: 100_000,
      hasMessages: true,
    }),
  );
  assert.ok(statsHtml.includes("cds-stats-row"), "StatsRow 应带 cds-stats-row 响应式类名");
  assert.ok(statsHtml.includes("tabular-nums"), "StatsRow 应启用等宽数字防抖动");

  // 交互测试：点击展开详情浮层，按 Escape 关闭
  await withDom(async ({ win, container }) => {
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          React.createElement(ComposerContextMeter, { usedTokens: 42_000, contextWindow: 200_000 }),
        );
      });
      const trigger = container.querySelector("button[aria-expanded]") as HTMLButtonElement | null;
      assert.ok(trigger, "应渲染上下文指示触发按钮");

      await act(async () => {
        trigger.click();
      });
      assert.equal(trigger.getAttribute("aria-expanded"), "true");
      assert.ok(container.textContent?.includes("/"), "点击后应展示上下文窗口浮层数值");

      await act(async () => {
        win.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      });
      assert.equal(trigger.getAttribute("aria-expanded"), "false");
      assert.ok(!container.textContent?.includes("/"), "按 Escape 后应关闭浮层");
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

test("ThinkingBlock: 流式 token 统计带 cds-num-tabular 防水平抖动", async () => {
  await withDom(async ({ container }) => {
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          React.createElement(ThinkingBlock, {
            thinkingBlock: { type: "thinking", thinking: "analyzing step by step", signature: "sig-1" } as any,
            context: {} as any,
            isCurrentlyThinking: true,
            liveThinkingTokenEstimate: { value: 420 },
          }),
        );
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 140));
      });
      const badge = container.querySelector(".cds-num-tabular");
      assert.ok(badge, "ThinkingTokenCount 应应用 cds-num-tabular");
      assert.ok(badge.textContent?.includes("tokens"), "应格式化渲染 token 估算值");
      assert.ok(
        container.querySelector('[data-thinking-live="true"]'),
        "实时思考态应带 data-thinking-live 标记",
      );
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

test('FilesWithChangesBar: hidden="until-found" 折叠与 beforematch 自动展开及 SVG 箭头', async () => {
  await withDom(async ({ win, container }) => {
    const root = createRoot(container);
    const mockSession: any = {
      sessionId: "fwc-until-found",
      messages: { value: [] },
      permissionRequests: {
        value: [
          {
            id: "req-1",
            toolName: "Edit",
            inputs: {
              file_path: "src/theme/gold.ts",
              old_string: "a",
              new_string: "b\nc",
            },
          },
        ],
      },
    };

    try {
      await act(async () => {
        root.render(
          React.createElement(FilesWithChangesBar, {
            session: mockSession,
            context: { session: { value: mockSession } } as any,
          }),
        );
      });

      const toggleBtn = container.querySelector("button[aria-expanded]") as HTMLButtonElement | null;
      const listEl = container.querySelector('[data-fwc-list="true"]') as HTMLElement | null;
      assert.ok(toggleBtn, "应有带 aria-expanded 属性的折叠切换按钮");
      assert.ok(listEl, "应渲染带 data-fwc-list 标记的文件列表容器");
      assert.equal(toggleBtn.getAttribute("aria-expanded"), "true");
      assert.equal(listEl.getAttribute("hidden"), null);
      assert.ok(!toggleBtn.textContent?.includes("⌃") && !toggleBtn.textContent?.includes("⌄"), "应使用 SVG 箭头而非文本字符");

      // 折叠：设置 hidden="until-found" 以便页面内查找命中
      await act(async () => {
        toggleBtn.click();
      });
      assert.equal(toggleBtn.getAttribute("aria-expanded"), "false");
      assert.equal(listEl.getAttribute("hidden"), "until-found");

      // 页面内查找命中触发 beforematch：自动恢复展开
      await act(async () => {
        listEl.dispatchEvent(new win.Event("beforematch"));
      });
      assert.equal(toggleBtn.getAttribute("aria-expanded"), "true");
      assert.equal(listEl.getAttribute("hidden"), null);
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

// ═══ 内联样式不能绕过 --app-* 抽象层(2026-11-29 第十一轮的机械复查) ═══
// 设置中心、文件变更条、模型供应商设置这几个组件把配色写死在 JSX 的 style 里,
// 主题层(注入的 <style>)对 inline style 没有任何办法。它们一旦直读
// --vscode-button-background / --vscode-badge-background / --vscode-focusBorder,
// 前几轮在弹窗上做的收口对它们就完全无效 —— 屏幕上仍是 IDE 蓝。
// 约定:宿主令牌只能作为 var(--app-*, ...) 的第二级兜底,不能当首选。
const INLINE_STYLE_SOURCES = [
  "webview-src/components/SettingsCenter/SettingsCenterDialog.tsx",
  "webview-src/components/FilesWithChangesBar.tsx",
  "webview-src/components/Onboarding.tsx",
  "webview-src/components/ModelProviderSection/ui.tsx",
  "webview-src/components/ModelProviderSection/ModelProviderSection.tsx",
  "webview-src/components/ModelProviderSection/ModelEditorDialog.tsx",
  // 第十二轮补入:这两个是"配色孤岛"最重的地方,MCP 添加服务器表单与 Hook 弹窗
  "webview-src/components/recovered/McpAddServerForm.tsx",
  "webview-src/components/HooksDialog.tsx",
];

// 分段控件/作用域 chip 的直接色值也必须消失(改由 .cds-chip 三种状态承担)
const CHIP_SOURCES = [
  "webview-src/components/recovered/McpAddServerForm.tsx",
  "webview-src/components/HooksDialog.tsx",
];

// 优先按仓库根解析;门禁从仓库根启动,手动跑也在根目录
function readRepoSource(rel: string): string {
  const abs = resolve(process.cwd(), rel);
  assert.ok(existsSync(abs), `找不到源文件: ${rel}(请在仓库根目录运行测试)`);
  return readFileSync(abs, "utf8");
}

test("内联样式配色必须走 --app-* 抽象层,宿主 --vscode-* 只能兜底", () => {
  const firstChoice = new RegExp(
    String.raw`(?<!, )var\(--vscode-(?:` +
      String.raw`button|badge|input-background|input-foreground|list-|focusBorder|` +
      String.raw`dropdown|progressBar|textLink|sideBar|editor-inactiveSelection|charts|` +
      String.raw`editor-background|foreground)`,
  );

  const offenders: string[] = [];
  for (const rel of INLINE_STYLE_SOURCES) {
    readRepoSource(rel)
      .split("\n")
      .forEach((line, index) => {
        if (firstChoice.test(line)) {
          offenders.push(`${rel}:${index + 1}  ${line.trim().slice(0, 96)}`);
        }
      });
  }

  assert.deepEqual(offenders, [], `以下内联配色绕过了 --app-* 抽象层:\n${offenders.join("\n")}`);
});

// ═══ 第十二轮:MCP 添加服务器表单 / Hook 弹窗的"配色孤岛" ═══
// 这两处把颜色写在 div/span[role=button] 的 style 里,主题层的 <style> 碰不到;
// 官方给的是 --vscode-badge-background(#2b313c 石板灰)与 --vscode-button-background
// (#0e639c IDE 蓝),在暖色弹窗里是两块冷色孤岛,而且整排没有 hover。
test("分段控件 .cds-chip:三态齐全、不刷实底、亮色回滚独立", async () => {
  await withDom(({ doc }) => {
    installObsidianGoldTheme(doc);
    const el = doc.querySelector("#claude-obsidian-gold-theme") as HTMLElement;
    const cssNoComment = (el.textContent || "").replace(/\/\*[\s\S]*?\*\//g, "");

    // ① 未选中:透明底,靠边框/文字表达可点
    assert.ok(/\.cds-chip\s*{[^}]*background: transparent/s.test(cssNoComment), "chip 未选中应为透明底");
    // ② 悬停:浮膜反馈(背景写在 JSX 里时也能生效的那套)
    assert.ok(
      /\.cds-chip:hover\s*{[^}]*background: var\(--app-ghost-button-hover-background\)/s.test(cssNoComment),
      "chip 必须有悬停反馈",
    );
    // ③ 选中:clay 淡染 + clay 边框,不是实底
    assert.ok(
      /\.cds-chip\[data-active="true"\]\s*{[^}]*background: rgba\(198, 97, 63, 0\.16\)/s.test(cssNoComment),
      "chip 选中态应为 clay 淡染",
    );
    assert.ok(
      /\.cds-chip\[data-active="true"\]\s*{[^}]*border-color: rgba\(198, 97, 63, 0\.55\)/s.test(cssNoComment),
      "chip 选中态要有 clay 边框",
    );
    // ④ 一排多个 chip 同时存在时不得亮成一片
    assert.ok(
      !/\.cds-chip[^{]*{[^}]*background: var\(--app-list-active-background\)/s.test(cssNoComment),
      "chip 不得刷 clay 实底",
    );
    // ⑤ 浅底上 #e8a184 只有 1.9:1,选中文字必须另给
    assert.ok(
      /body\.vscode-light \.cds-chip\[data-active="true"\][^{]*{[^}]*color: #a8441f/s.test(cssNoComment),
      "亮色下 chip 选中文字要压深",
    );
    // ⑥ div[role=button] 没有 :disabled,不能只给 button 写悬停
    assert.ok(/\[role="button"\]\.cds-inline-btn:hover/.test(cssNoComment), "伪按钮需要独立的悬停规则");
  });
});

test("MCP/Hook 表单:冷色字面量与石板灰/IDE 蓝实底已清零", () => {
  const source = CHIP_SOURCES.map(readRepoSource).join("\n");

  // 曾经的写法:确认按钮是一块 #f1f5f9 冷白板配 #0f172a 海军蓝文字;
  // 代码井 #18191c;警示点用 Tailwind 的 #eab308;chip 实底 #2b313c
  for (const bad of ['background: "#f1f5f9"', 'color: "#0f172a"', 'background: "#18191c"', 'color: "#eab308"']) {
    assert.ok(!source.includes(bad), `不得再把配色写死为 ${bad}`);
  }

  // 必须真的挂上 chip 类,而不是只留一条没人用的 CSS
  // 源码里 3 处:模式开关 1 + 作用域 map 1(渲染出 3 个)+ 快捷填入 map 1(渲染出 N 个)
  const chipUsages = (source.match(/className="cds-chip"/g) || []).length;
  assert.ok(chipUsages >= 3, `chip 应挂在模式开关 / 作用域 / 快捷填入上,实际 ${chipUsages} 处`);
  assert.ok(/data-active=\{/.test(source), "chip 的选中态应由 data-active 驱动");

  // 幽灵按钮(格式化/解析至表单/取消)原本三处零反馈
  const ghost = (source.match(/role="button"\n\s+tabIndex=\{0\}\n\s+className="cds-inline-btn"/g) || []).length;
  assert.ok(ghost >= 2, `幽灵按钮应复用 .cds-inline-btn 的悬停膜,实际 ${ghost} 处`);
});

test("供应商设置左栏导航与设置中心用同一把尺子(淡染,非 clay 实底)", () => {
  const source = readRepoSource("webview-src/components/ModelProviderSection/ModelProviderSection.tsx");
  assert.ok(source.includes("var(--app-nav-active-background"), "左栏选中态应走导航令牌");
  assert.ok(!source.includes("props.selected ? COLORS.listActive"), "不得再用列表实底(list-active = clay 实底)");
  assert.ok(/role="button"\n\s+tabIndex=\{0\}\n\s+className="cds-inline-btn"/.test(source), "左栏项需要有悬停反馈");
});

// ═══ 第十三轮:令牌层的"暗色专属值不许漏到浅底" ═══
// 主题的 :root 覆盖 62 个令牌,亮色块只回滚 27 个时,剩下的十几个不是"偏暗",
// 是彻底反了:菜单底 #2f2d29(18 处)、权限卡底 #323029(25 处)、
// 描边白 15%(37 处,白底上隐形)、列表 hover 白 5.5%(32 处,等于没有)、
// 链接 #7fb2f0(2.4:1)、警示 #e5a54b(2.0:1)。
// 这里把"每个暗色覆盖都必须有亮色回滚"固化成不变量。
const THEME_NEUTRAL_TOKENS = new Set([
  // 动效常量:与配色无关
  "--cds-btn-spring",
  "--cds-ease-snap",
  "--cds-scroll-fade-size",
  // 用户气泡:固定深蓝实底 + 亮蓝正文,是刻意的"官方原样"定制
  "--incipit-user-bubble-bg",
  "--incipit-user-bubble-fg",
  "--incipit-user-bubble-radius",
  // 半透明 clay 淡染:浅底上仍是淡染,文字已由 --app-inline-code-foreground 压深
  "--app-inline-code-background",
  "--app-list-drop-background",
  // 白字:永远压在 clay 实底上(浅底下 clay 已压深到 #b1502f)
  "--app-claude-ivory",
  "--app-button-foreground",
  // 派生量:跟随 --app-claude-orange(它自己会回滚)
  "--app-effort-fill-color",
  // plan 琥珀:同时是发送按钮的底色(浅琥珀配深墨字),不能压深;
  // 作为图标色时的对比由 body.vscode-light 的图标规则单独处理
  "--app-plan-mode-color",
  // banner 用中性灰 tint,经 color-mix 与前景色混合,两色皆可
  "--app-banner-tint",
]);

function extractBlock(css: string, selectorMatch: RegExp): string {
  const m = selectorMatch.exec(css);
  assert.ok(m, `主题里找不到 ${selectorMatch} 块`);
  const start = css.indexOf("{", m.index);
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") {
      depth--;
      if (depth === 0) return css.slice(start + 1, i);
    }
  }
  return "";
}

test("令牌层不变量:每个暗色覆盖都必须有亮色回滚", async () => {
  await withDom(({ doc }) => {
    installObsidianGoldTheme(doc);
    const el = doc.querySelector("#claude-obsidian-gold-theme") as HTMLElement;
    const css = (el.textContent || "").replace(/\/\*[\s\S]*?\*\//g, "");

    // 暗色:主题里所有 :root / html 块
    const dark = new Map<string, string>();
    const rootRe = /(^|\})\s*(:root|html)\s*\{/g;
    let m: RegExpExecArray | null;
    while ((m = rootRe.exec(css)) !== null) {
      const block = extractBlock(css.slice(m.index), /:root|html/);
      for (const dm of block.matchAll(/(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g)) {
        if (!dark.has(dm[1])) dark.set(dm[1], dm[2].trim());
      }
    }

    // 亮色:任何选择器里带 vscode-light 的块
    const light = new Set<string>();
    const lightRe = /[^{}]*vscode-light[^{}]*\{/g;
    while ((m = lightRe.exec(css)) !== null) {
      const block = extractBlock(css.slice(m.index), /vscode-light/);
      for (const dm of block.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)) light.add(dm[1]);
    }

    assert.ok(dark.size > 30, `暗色覆盖数量异常:${dark.size}`);

    const missing = [...dark.keys()]
      .filter((t) => !light.has(t) && !THEME_NEUTRAL_TOKENS.has(t))
      .sort();

    assert.deepEqual(
      missing,
      [],
      `这些令牌只在暗色改了,亮色会漏出暗色值:\n${missing
        .map((t) => `  ${t} = ${dark.get(t)}`)
        .join("\n")}`,
    );
  });
});

test("亮色回滚的取值本身要在浅底上站得住", async () => {
  await withDom(({ doc }) => {
    installObsidianGoldTheme(doc);
    const el = doc.querySelector("#claude-obsidian-gold-theme") as HTMLElement;
    const css = (el.textContent || "").replace(/\/\*[\s\S]*?\*\//g, "");
    const light = extractBlock(css, /body\.vscode-light,\s*body\.vscode-high-contrast-light\s*\{/);

    // 浅底上"隐形"的旧值不能再出现
    for (const bad of [
      "#2f2d29", // 菜单底(深)
      "#2e2c28", // 工具块底(深)
      "#323029", // 次级输入底(深)
      "rgba(245, 244, 239, 0.15)", // 描边:白 15% = 隐形
      "rgba(245, 244, 239, 0.055)", // 列表 hover:白底上等于没有
      "#7fb2f0", // 链接:2.4:1
      "#e5a54b", // 警示强调:2.0:1
      "#eeb18f", // 行内代码文字:1.8:1
    ]) {
      assert.ok(!light.includes(bad), `亮色块不得再用 ${bad}(浅底上不可读或不可见)`);
    }

    // clay 在浅底压深到白字 4.8:1
    assert.ok(light.includes("--app-button-background: #b1502f"), "浅底主按钮应压深到 #b1502f");
    assert.ok(light.includes("--app-list-active-background: #b1502f"), "浅底选中行应压深");
    // 强调色作文字用时压深
    assert.ok(light.includes("--app-claude-orange: #a8441f"), "浅底链接文字应压深");
    // plan 图标单独压深(按钮底色不能动)
    assert.ok(
      /body\.vscode-light \.container_hc5dvw\[data-permission-mode="plan"\] \.icon_hc5dvw/.test(css),
      "浅底 plan 图标需要单独压深",
    );
  });
});

// ═══ 第十四轮:死代码防复活 ═══
// 构建脚本是 `esbuild ... --loader:.css=empty`,任何 `import "*.css"` 都会被清成
// 空模块 —— 文件在、语法在、构建不报错,但样式一丁点都不会进产物。这正是历史上
// 三坨死代码的成因:
//   · webview-src/cds-theme.css(70KB)—— 在 main.tsx 里 import 着,实际零效果
//   · webview-src/cds/cds-theme.css(78KB)—— 无人引用,还与上一份分叉成两个副本
//   · webview-src/components/composerStats/composerStats.css(125 行)—— 类名
//     (context-meter-*)早已与组件实际用的 (composer-stats-trigger)脱节
//   · webview/cds.css(58KB)—— 构建产物,但 webview HTML 只加载 index.css/index.js
// 约定:样式来源有且只有两条 —— 官方 webview/index.css(不动)与运行时注入的
// obsidian-gold-theme.ts(--app-* 令牌层)。webview-src 下不再允许出现 .css 源文件。
test("死代码防复活:webview-src 零 .css,且禁止再写 import \"*.css\"", () => {
  const collect = (dir: string, exts: string[], skipDirs: string[] = []): string[] => {
    const out: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (skipDirs.includes(entry.name)) continue;
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) out.push(...collect(full, exts, skipDirs));
      else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
    }
    return out;
  };

  // ① webview-src 下零 .css 源文件
  const cssFiles = collect(resolve(process.cwd(), "webview-src"), [".css"]);
  assert.deepEqual(
    cssFiles.map((f) => f.replace(`${resolve(process.cwd(), "webview-src")}/`, "")),
    [],
    `webview-src 下不应再有 .css 源文件(会被 --loader:.css=empty 清空成死代码):${cssFiles.join(", ")}`,
  );

  // ② 源码里不得再出现 import "*.css"(测试目录独立打包,不在此列)
  const cssImport = new RegExp(String.raw`import\s+["'][^"']*\.css["']`);
  const offenders: string[] = [];
  for (const file of collect(resolve(process.cwd(), "webview-src"), [".ts", ".tsx"])) {
    if (file.includes("/webview-src/test/")) continue;
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (cssImport.test(line)) offenders.push(`${file.replace(`${resolve(process.cwd())}/`, "")}:${i + 1}`);
      });
  }
  assert.deepEqual(offenders, [], `这些 import 会被构建清空成空模块:${offenders.join(", ")}`);

  // ③ 前提仍然成立:构建确实用 --loader:.css=empty(前提变了,①②的结论才需要重估)
  const pkg = readRepoSource("package.json");
  assert.ok(pkg.includes("--loader:.css=empty"), "构建的 css loader 策略变了,死代码结论需重新评估");

  // ④ webview/ 下只允许官方 CSS 产物,杜绝再塞进无人引用的副本
  const webviewCss = collect(resolve(process.cwd(), "webview"), [".css"]).map((f) =>
    f.replace(`${resolve(process.cwd(), "webview")}/`, ""),
  );
  const allowed = new Set(["index.css", "index.original.css"]);
  assert.deepEqual(
    webviewCss.filter((f) => !allowed.has(f)),
    [],
    `webview/ 下出现无人引用的 CSS 产物:${webviewCss.join(", ")}`,
  );
});

// ═══ 第十五轮:主题层类名必须真实存在(哈希漂移 / 拼错的守卫) ═══
//
// 官方 CSS Modules 的类名带哈希后缀(.sessionItem_OOQiHg)。主题层要覆盖某个
// 组件,就必须写对它带哈希的全名 —— 写错一个字符,规则照样"生效"(CSS 解析
// 不报错),但**永远匹配不到任何元素**,静默空转。
//
// 真实翻车案例:.messages_07S1Yg —— 消息滚动容器的真实类名是
// .messagesContainer_07S1Yg(styles.ts:69),早期写漏了 Container,于是"窄容器
// 溢出防线"整条一直空转;而官方给容器的是 overflow-x:hidden,超宽内容是
// **被裁掉**而不是被兜住。同族的历史还有 composerStats.css 里的
// .context-meter-trigger(组件早已改名 .composer-stats-trigger)。
//
// 断言:主题层用到的每一个类名,必须能在「官方 index.css」或「我们的源码」
// 里找到;属性选择器 [class*="X"] 的 X 必须是某个官方类的前缀。
test("主题层类名必须真实存在:官方 index.css 或我们的源码里都得有", async () => {
  await withDom(({ doc }) => {
    installObsidianGoldTheme(doc);
    const el = doc.querySelector("#claude-obsidian-gold-theme") as HTMLElement;
    const themeCss = (el.textContent || "").replace(/\/\*[\s\S]*?\*\//g, "");

    // ① 官方 index.css 里真实存在的类
    const official = new Set<string>();
    const officialCss = readRepoSource("webview/index.css")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/"(?:[^"\\]|\\.)*"/g, '""')
      .replace(/'(?:[^'\\]|\\.)*'/g, "''");
    for (const m of officialCss.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) official.add(m[1]);

    // ② 我们自己定义的类(源码里出现过的字面量)。
    //    关键:必须排除主题文件自身,否则主题里写的类名会把"我们自己"这侧
    //    填满,断言就永远为真、等于没有守卫。
    const ours = new Set<string>();
    const srcDir = resolve(process.cwd(), "webview-src");
    const themeFile = resolve(srcDir, "obsidian-gold-theme.ts");
    const collectFiles = (dir: string, out: string[] = []): string[] => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "test") continue;
        const full = resolve(dir, entry.name);
        if (entry.isDirectory()) collectFiles(full, out);
        else if (/\.(tsx?|jsx?)$/.test(entry.name)) out.push(full);
      }
      return out;
    };
    for (const file of collectFiles(srcDir)) {
      if (file === themeFile) continue;
      const code = readFileSync(file, "utf8");
      for (const m of code.matchAll(/["'`]([a-zA-Z0-9_\- ]+)["'`]/g)) {
        for (const token of m[1].split(/\s+/)) {
          const t = token.trim();
          if (t && /^[a-zA-Z][\w-]*$/.test(t)) ours.add(t);
        }
      }
    }

    // ③ 宿主注入到 body 上的主题类(不在 index.css 里,也不是我们的)
    const HOST_BODY_CLASSES = new Set([
      "vscode-light",
      "vscode-high-contrast-light",
      "vscode-reduce-motion",
    ]);

    // ④ 主题层用到的类:先摘掉属性选择器,避免把 [class*="X"] 里的 X 当类名
    const withoutAttr = themeCss.replace(/\[[^\]]*\]/g, "");
    const used = new Set<string>();
    for (const m of withoutAttr.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) used.add(m[1]);

    const orphans = [...used].filter(
      (c) => !official.has(c) && !ours.has(c) && !HOST_BODY_CLASSES.has(c),
    );
    assert.deepEqual(
      orphans,
      [],
      `主题层引用了不存在的类(规则会静默空转):\n${orphans.map((c) => `  .${c}`).join("\n")}`,
    );

    // ⑤ 属性选择器里的前缀必须能命中官方类
    for (const m of themeCss.matchAll(/\[class\*=["']?([^"'\]]+)["']?\]/g)) {
      const prefix = m[1];
      assert.ok(
        [...official].some((c) => c.startsWith(prefix)),
        `[class*="${prefix}"] 匹配不到任何官方类`,
      );
    }
  });
});

// ═══ 第十八轮:阅读栏宽度必须保持官方原版(2026-11-29 十八轮 → 二十三时修正) ═══
//
// 三轮演进(每一次都被用户否掉,这里把教训固化成不变量):
//   十六轮:我给 `.messagesContainer > .turn` 加了 max-width:48rem(768px),
//     而官方输入区三兄弟全是 680px → 正文列 738px、输入框 687px、状态行贴左,
//     三套左边界,用户截图指认"宽度比例有问题"。
//   十八轮(a):我��正文列收窄到 680px 与输入框对齐 —— 对齐了,但两侧空一大片。
//   十八轮(b):用户"阅读栏宽度能变大么,之前好像是自适应的" → 我把 680 抽成
//     --cds-content-max:960px 并让**输入框也跟着变宽** → 用户:"输入框保持原来的啊"。
//   现在(修正):**彻底回退,主题层不再碰任何宽度** ——
//     正文列/忙碌状态行 = 官方原版(无宽度限制,.messagesContainer 是 flex column,
//     作为 flex item 默认 stretch → 自适应撑满内容盒);
//     输入区三兄弟 = 官方原版(max-width:680px 居中)。
//     即"阅读栏随面板自适应变宽,输入框保持原来的 680px"。
//
// 不变量(主题层对这五处的宽度**零介入**):
//   ① 主题层不得出现针对它们的 width / max-width / margin 覆盖;
//   ② 官方输入区基准宽度唯一(从官方 index.css 现读);
//   ③ 官方对 .turn / .spinnerRow 本身就没有宽度限制(前提:官方原版就是自适应);
//   ④ 主题层不得复活 --cds-content-max 之类半吊子宽度变量。
test("阅读栏宽度保持官方原版:正文自适应撑满 / 输入框固定 680px,主题层零介入", async () => {
  await withDom(({ doc }) => {
    installObsidianGoldTheme(doc);
    const el = doc.querySelector("#claude-obsidian-gold-theme") as HTMLElement;
    const themeCss = (el.textContent || "").replace(/\/\*[\s\S]*?\*\//g, "");

    // ① 官方输入区的基准宽度(从官方 index.css 里现读,不写死 680)
    const officialCss = readRepoSource("webview/index.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const officialInputWidths = new Set<string>();
    for (const m of officialCss.matchAll(
      /\.((?:inputWrapper_cKsPxg)|(?:inputContainer_07S1Yg)|(?:permissionsContainer_07S1Yg))\s*\{([^}]*)\}/g,
    )) {
      const w = m[2].match(/max-width:\s*([\d.]+px)/);
      if (w) officialInputWidths.add(w[1]);
    }
    assert.equal(
      officialInputWidths.size,
      1,
      `官方输入区基准宽度应当唯一,实测 ${[...officialInputWidths].join(",")}`,
    );
    const baselinePx = parseFloat([...officialInputWidths][0]);

    // ② 主题层不得对这五处施加任何宽度/居中覆盖
    const widthRules = [
      ".messagesContainer_07S1Yg > .turn_07S1Yg",
      ".messagesContainer_07S1Yg > .spinnerRow_07S1Yg",
      ".inputContainer_07S1Yg",
      ".permissionsContainer_07S1Yg",
      ".inputWrapper_cKsPxg",
    ];
    for (const sel of widthRules) {
      const re = new RegExp(
        sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}",
        "g",
      );
      for (const m of themeCss.matchAll(re)) {
        assert.ok(
          !/\bwidth\s*:/.test(m[1]) && !/\bmax-width\s*:/.test(m[1]),
          `主题层不得覆盖 ${sel} 的宽度 —— 官方几何是"正文自适应撑满 / 输入框 680px 居中",` +
            `主题层一插手就会重新制造上下两套宽度:${m[1].trim()}`,
        );
        assert.ok(
          !/\bmargin-inline\s*:/.test(m[1]) && !/\bleft\s*:/.test(m[1]) && !/\bright\s*:/.test(m[1]),
          `主题层不得覆盖 ${sel} 的定位/居中 —— 输入区是绝对定位,改 left/right 会连带挪动输入框`,
        );
      }
    }

    // ③ 官方对 .turn / .spinnerRow 本身就没有宽度限制(前提:官方原版即自适应)
    assert.ok(
      !/\.turn_07S1Yg\s*\{[^}]*max-width/.test(officialCss),
      "官方 .turn_07S1Yg 已有 max-width,阅读栏自适应的前提变了,需要重新评估",
    );
    assert.ok(
      !/\.spinnerRow_07S1Yg\s*\{[^}]*max-width/.test(officialCss),
      "官方 .spinnerRow_07S1Yg 已有 max-width,阅读栏自适应的前提变了,需要重新评估",
    );
    // 官方输入区基准必须是 680px(用户明确要求"输入框保持原来的")
    assert.equal(baselinePx, 680, `官方输入区基准应为 680px,实测 ${baselinePx}px`);

    // ④ 主题层不得复活半吊子宽度变量
    assert.ok(
      !/--cds-content-max/.test(themeCss),
      "阅读栏宽度已回退官方原版,不得留 --cds-content-max 之类的半吊子变量",
    );
  });
});

// ═══ 第十七轮:部署完整性 —— 所有 IDE 里的扩展产物必须与仓库一致 ═══
//
// 真机事故:上一轮我"部署"只同步了 Antigravity 目录
// (~/.antigravity-ide/extensions/claude-restored.claude-code-restored-2.1.317),
// 但用户在 Trae 跑的是另一个目录(~/.trae-cn/extensions/gode-code.gode-code-2.1.317,
// 20:46 从 vsix 装的)。两份目录内容不同步 → 用户看到的还是带 bug 的旧包,
// 而日志里的 bundleVersion 与仓库对不上,排查绕了半天才发现。
//
// 坑点:两个目录名完全不一样(目录名是安装时留下的,package.json 里的
// name/publisher 才是真身份,两边都是 gode-code/gode-code),靠目录名找目标
// 必然漏。所以这里不认名字,只认"凡是装了 webview/index.js 的扩展目录,
// 其内容必须与仓库产物逐字节一致"。
test("部署完整性:所有 IDE 扩展目录的 webview 产物必须与仓库一致", () => {
  const repoJs = readFileSync(resolve(process.cwd(), "webview/index.js"));
  const repoCss = readFileSync(resolve(process.cwd(), "webview/index.css"));

  const HOME = process.env.HOME || "";
  const EXT_ROOTS = [
    resolve(HOME, ".antigravity-ide/extensions"),
    resolve(HOME, ".trae-cn/extensions"),
  ];

  const stale: string[] = [];
  let checked = 0;
  for (const root of EXT_ROOTS) {
    if (!existsSync(root)) continue;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      // 跳过备份目录(.bak-*):它们不活跃,IDE 不会加载,内容过期是正常的
      if (/\.bak[-.]/.test(entry.name)) continue;
      const dir = resolve(root, entry.name);
      const js = resolve(dir, "webview/index.js");
      if (!existsSync(js)) continue; // 不是本扩展
      checked++;
      const dirCss = resolve(dir, "webview/index.css");
      const jsOk = readFileSync(js).equals(repoJs);
      const cssOk = !existsSync(dirCss) || readFileSync(dirCss).equals(repoCss);
      if (!jsOk || !cssOk) {
        stale.push(
          `${dir}: index.js${jsOk ? "" : "不一致"} index.css${cssOk ? "" : "不一致"}`,
        );
      }
    }
  }

  assert.deepEqual(
    stale,
    [],
    `这些扩展目录里的产物已过期(用户会继续看到旧 UI):\n${stale.join("\n")}\n` +
      `注意:两个 IDE 的目录名可能不同(以 package.json 的 name/publisher 为准),` +
      `本扩展在 Trae 下是 gode-code.gode-code-*。`,
  );
  // 至少要找到一个目标目录,否则说明本机没装,守卫形同虚设
  assert.ok(checked > 0, "未找到任何已安装的扩展目录,部署守卫无法生效");
});

// ═══ 第十九轮:工具卡增强(第二十一轮修订)—— 图标 / 状态点 / 默认全折叠 ═══
//
// 官方 ToolCard(kse @269669)是 div.root_ZUQaOA > summary + body 的裸结构:
// summary 不在 details 里点击无折叠,标题无图标无状态,多工具并列时 IN/OUT
// 全文永远展开,长对话被工具卡正文淹没。toolCardEnhance.ts 在运行时 DOM 层
// 补齐:图标按类着色、状态点、点击折叠。
//
// 修订史:
//   第二十轮(用户指令「tool 区域默认保持折叠,不要自动展开;状态点重复」):
//     - 一律默认折叠(进行中的卡也折叠),手动碰过的卡重扫永不覆盖;
//     - 状态点曾改成状态文字(当时误判与官方时间线轨道圆点重复);
//   第二十一轮(用户指令「状态用点就好了啊,前面不是有一排点不是状态么」):
//     - 确认官方时间线轨道圆点是**行类型标记**而非状态,与我们的点不重复;
//     - 状态文字改回状态点(绿=完成/红=失败/灰呼吸=运行中);
//     - 保留:一律默认折叠 + 忙碌启发式(无 OUT 行的无输出类工具用
//       「官方 .spinnerRow 存在且本卡是最后一张」区分 running 与 done,
//       不再永远"进行中")。
//
// 不变量:
//   ① 注入节点进 header span 内部(summary 是 -webkit-box 纵向,兄弟节点会竖堆);
//   ② 幂等 —— 重扫不重复注入(React 抹掉后靠 MutationObserver 自愈,不是靠堆叠);
//   ③ 手动碰过的卡(data-cds-manual)重扫永不覆盖;
//   ④ 一律默认折叠;唯一例外:正文含真实表单控件(文本框必须可见才能键入);
//   ⑤ 必须注入 .cds-tool-status 状态点,三态颜色齐全(第二十一轮回归:
//      不许再改回文字形态);
//   ⑥ 前面的点全列移除(二次修订):官方时间线行 ::before 圆点
//      (dotSuccess/dotFailure/dotProgress,与本点语义重复)**全列隐藏** ——
//      首版只藏工具卡行,思考行/纯文本行前点仍在,用户截图指认后改全列;
//      状态只看后面的点(data-cds-status);轨道竖线(:after)必须保留;
//   ⑦ header 里的文件链接/按钮点击不触发折叠;
//   ⑧ 状态判定随 busy 启发式准确切换。
test("工具卡增强:默认全折叠、状态点与忙碌启发式", async () => {
  await withDom(({ doc }) => {
    installObsidianGoldTheme(doc);
    doc.body.innerHTML = `
      <div class="root_ZUQaOA" id="done">
        <div class="toolSummary_ZUQaOA"><span><span class="toolNameText_ZUQaOA">Bash</span></span></div>
        <div class="toolBody_ZUQaOA"><div class="toolBodyGrid_ZUQaOA">
          <div class="toolBodyRow_ZUQaOA"><div class="toolBodyRowLabel_ZUQaOA">IN</div></div>
          <div class="toolBodyRow_ZUQaOA"><div class="toolBodyRowLabel_ZUQaOA">OUT</div></div>
        </div></div>
      </div>
      <div class="root_ZUQaOA" id="err">
        <div class="toolSummary_ZUQaOA"><span><span class="toolNameText_ZUQaOA">Write</span></span></div>
        <div class="secondaryLine_mLrg7g"><span class="content_mLrg7g">Write failed</span></div>
        <div class="toolBody_ZUQaOA"><div class="toolBodyGrid_ZUQaOA">
          <div class="toolBodyRow_ZUQaOA"><div class="toolBodyRowLabel_ZUQaOA">IN</div></div>
        </div></div>
      </div>
      <div class="root_ZUQaOA" id="read">
        <div class="toolSummary_ZUQaOA"><span><span class="toolNameText_ZUQaOA">Read</span></span></div>
        <div class="toolBody_ZUQaOA"><div class="toolBodyGrid_ZUQaOA">
          <div class="toolBodyRow_ZUQaOA"><div class="toolBodyRowLabel_ZUQaOA">IN</div></div>
        </div></div>
      </div>
      <div class="root_ZUQaOA" id="form">
        <div class="toolSummary_ZUQaOA"><span><span class="toolNameText_ZUQaOA">AskUserQuestion</span></span></div>
        <div class="toolBody_ZUQaOA"><input type="text" /></div>
      </div>`;

    // 对话不在忙碌(无官方 spinnerRow):无输出的 read 卡也应判完成
    const first = enhanceToolCards(doc);
    assert.ok(first >= 4, `四张卡都应被装饰,实际 ${first}`);

    // ① 类别 + 图标 + 状态点都注入 header span 内部
    const done = doc.getElementById("done")!;
    assert.equal(done.getAttribute("data-cds-tool"), "bash", "Bash 应分类为 bash");
    const header = done.querySelector(".toolSummary_ZUQaOA")!.firstElementChild!;
    assert.ok(header.querySelector(":scope > .cds-tool-icon"), "图标应注入 header span 内部(而非 summary 直接子节点)");
    assert.ok(
      header.querySelector(":scope > .cds-tool-status"),
      "状态点必须注入 header span 尾部(第二十一轮:不许改回文字形态)",
    );
    assert.ok(header.querySelector(":scope > .cds-tool-chevron"), "chevron 应注入 header span 尾部");

    // ② 状态判定 v2:OUT→ok;失败语义→error;无输出且对话不忙→ok(非 running)
    assert.equal(done.getAttribute("data-cds-status"), "ok", "有 OUT 行应判定 ok");
    const err = doc.getElementById("err")!;
    assert.equal(err.getAttribute("data-cds-status"), "error", "状态行 Write failed 应判定 error");
    const read = doc.getElementById("read")!;
    assert.equal(read.getAttribute("data-cds-status"), "ok", "无输出类工具在对话不忙时应判完成(不再永远 idle)");

    // ③ 忙碌启发式:官方 spinnerRow 存在且本卡是最后一张 → running;
    //    非最后一张的无输出卡不受影响(对话已推进 = 终态)
    doc.body.insertAdjacentHTML(
      "beforeend",
      `<div class="spinnerRow_07S1Yg"></div>
       <div class="root_ZUQaOA" id="live">
         <div class="toolSummary_ZUQaOA"><span><span class="toolNameText_ZUQaOA">Bash</span></span></div>
         <div class="toolBody_ZUQaOA"><div class="toolBodyGrid_ZUQaOA">
           <div class="toolBodyRow_ZUQaOA"><div class="toolBodyRowLabel_ZUQaOA">IN</div></div>
         </div></div>
       </div>`,
    );
    enhanceToolCards(doc);
    const live = doc.getElementById("live")!;
    assert.equal(live.getAttribute("data-cds-status"), "running", "忙碌时最后一张无输出卡应判定 running");
    assert.equal(
      read.getAttribute("data-cds-status"),
      "ok",
      "忙碌时非最后一张的无输出卡仍应判完成(对话已推进)",
    );

    // ④ 默认全折叠:连 running 卡也折叠(用户指令:不要自动展开)
    for (const id of ["done", "err", "read", "live"]) {
      assert.equal(
        doc.getElementById(id)!.getAttribute("data-cds-collapsed"),
        "1",
        `${id} 应默认折叠(包括进行中的卡)`,
      );
    }
    // 唯一例外:正文含真实表单控件的卡(文本框必须可见才能键入)
    const form = doc.getElementById("form")!;
    assert.equal(form.getAttribute("data-cds-collapsed"), "0", "含表单控件的卡必须保持展开");

    // ⑤ 幂等:重复扫描不重复注入(图标与状态点各恰好一个)
    const iconsAfterFirst = doc.querySelectorAll(".cds-tool-icon").length;
    const dotsAfterFirst = doc.querySelectorAll(".cds-tool-status").length;
    enhanceToolCards(doc);
    assert.equal(doc.querySelectorAll(".cds-tool-icon").length, iconsAfterFirst, "重扫不得重复注入图标");
    assert.equal(doc.querySelectorAll(".cds-tool-status").length, dotsAfterFirst, "重扫不得重复注入状态点");

    // ⑥ 手动展开:置 manual 后,重扫不得把它折回去(包括 running 卡)
    live.setAttribute("data-cds-collapsed", "0");
    live.setAttribute("data-cds-manual", "1");
    enhanceToolCards(doc);
    assert.equal(live.getAttribute("data-cds-collapsed"), "0", "手动状态必须被重扫尊重(running 卡也不例外)");

    // ⑦ 点击折叠:点 summary 翻转并标记 manual;点 header 内的链接不翻转
    const click = (el: Element) => {
      el.dispatchEvent(new (doc.defaultView as unknown as typeof window).MouseEvent("click", { bubbles: true }));
    };
    click(live.querySelector(".toolSummary_ZUQaOA")!);
    assert.equal(live.getAttribute("data-cds-collapsed"), "1", "手动展开后点击应折回");
    assert.equal(live.getAttribute("data-cds-manual"), "1", "点击应标记 manual");
    doc.body.insertAdjacentHTML(
      "beforeend",
      `<div class="root_ZUQaOA" id="linked">
        <div class="toolSummary_ZUQaOA"><span><span class="toolNameText_ZUQaOA">Read</span> <a href="#">file.ts</a></span></div>
        <div class="toolBody_ZUQaOA"><div class="toolBodyGrid_ZUQaOA">
          <div class="toolBodyRow_ZUQaOA"><div class="toolBodyRowLabel_ZUQaOA">OUT</div></div>
        </div></div>
      </div>`,
    );
    enhanceToolCards(doc);
    const linked = doc.getElementById("linked")!;
    assert.equal(linked.getAttribute("data-cds-tool"), "read", "Read 应分类为 read");
    click(linked.querySelector('a[href]')!);
    assert.equal(linked.getAttribute("data-cds-collapsed"), "1", "链接点击不应触发折叠");
    assert.equal(linked.getAttribute("data-cds-manual"), null, "链接点击不应标记 manual");

    // ⑧ 键盘:summary 聚焦后 Enter 折叠展开,aria-expanded 同步
    const summary = linked.querySelector(".toolSummary_ZUQaOA") as HTMLElement;
    assert.ok(summary.hasAttribute("tabindex"), "summary 应可聚焦");
    summary.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    assert.equal(linked.getAttribute("data-cds-collapsed"), "0", "Enter 应切换折叠态");
    assert.equal(summary.getAttribute("aria-expanded"), "true", "aria-expanded 应与折叠态同步");
  });
});

test("工具卡增强 CSS:折叠规则、状态点三态、图标类别色、无文字形态残留", async () => {
  await withDom(({ doc }) => {
    installObsidianGoldTheme(doc);
    const el = doc.querySelector("#claude-obsidian-gold-theme") as HTMLElement;
    const css = (el.textContent || "").replace(/\/\*[\s\S]*?\*\//g, "");

    // ① 折叠只藏 summary 以外的卡体(引擎包裹层类名未知,用 :not 兜住)
    assert.ok(
      css.includes('[data-cds-collapsed="1"] > *:not(.toolSummary_ZUQaOA)'),
      "折叠规则必须只藏 summary 以外的直接子节点",
    );
    // ② 状态点回归(第二十一轮):.cds-tool-status 三态齐全;
    //    第二十轮的文字形态不得残留
    for (const s of ["ok", "error", "running", "idle"]) {
      assert.ok(
        css.includes(`[data-cds-status="${s}"]`),
        `状态点应有 ${s} 态样式`,
      );
    }
    assert.ok(css.includes(".cds-tool-status"), "应有状态点元素样式");
    assert.equal(css.includes(".cds-tool-state"), false, "第二十轮状态文字样式(.cds-tool-state)不得残留");
    assert.ok(css.includes("@keyframes cds-tool-status-pulse"), "运行中状态点应有呼吸动画");
    // 状态点必须是圆点(宽高相等 + border-radius:50%)
    const dotRule = css.match(/\.cds-tool-status\s*\{([^}]*)\}/);
    assert.ok(dotRule, "应有 .cds-tool-status 基础规则");
    assert.match(dotRule[1], /border-radius:\s*50%/, "状态点必须是圆形");
    assert.match(dotRule[1], /width:\s*7px/, "状态点应为 7px 小圆");
    // ③ 图标类别色:核心几类
    for (const k of ["bash", "read", "edit", "search", "web", "agent", "mcp"]) {
      assert.ok(
        css.includes(`[data-cds-tool="${k}"]`),
        `图标应有 ${k} 类别色`,
      );
    }
    // ④ 亮色回滚独立成块(不在深色规则上硬调)
    assert.match(
      css,
      /body\.vscode-light \.root_ZUQaOA[^{]*{[^}]*border-color/,
      "亮色主题应有卡片描边回滚",
    );
    // ⑤ chevron 旋转指示折叠态
    assert.match(
      css,
      /\[data-cds-collapsed="1"\] \.cds-tool-chevron[^{]*{[^}]*rotate\(-90deg\)/s,
      "折叠态 chevron 应旋转指示",
    );
    // ⑥ summary 必须是点击目标(cursor)
    assert.match(css, /\.toolSummary_ZUQaOA[^{]*{[^}]*cursor:\s*pointer/s, "summary 应有 pointer 光标");
    // ⑦ 前面的点(第二十一轮二次修订,用户指令「为什么前面还有点显示啊」):
    //    官方时间线行 ::before 圆点**全列隐藏**(首次只藏工具卡行,思考行/
    //    纯文本行前点仍在,用户要求彻底去掉) —— 状态只看卡内状态点;
    //    轨道竖线(:after)不是点,不得被隐藏。
    assert.match(
      css,
      /\.timelineMessage_07S1Yg:before\s*\{[^}]*visibility:\s*hidden/,
      "官方时间线行前点必须全列隐藏(不能只藏工具卡行,思考行/文本行的点也要去)",
    );
    assert.doesNotMatch(
      css,
      /\.timelineMessage_07S1Yg:has\(\.root_ZUQaOA\):before/,
      "旧版 :has 限定规则不得残留 —— 必须全列生效,不能只藏工具卡行",
    );
    assert.doesNotMatch(
      css,
      /\.timelineMessage_07S1Yg[^{]*:after\s*\{[^}]*(visibility|display)/,
      "轨道竖线(:after)不是点,必须保留",
    );
  });
});

// ═══ 第二十二轮:会话列表拖拽禁用(2026-11-30)═══
//
// 用户报告:「把拖拽关了,感觉点击经常失效」。官方会话项是
// `<button class="sessionItem_OOQiHg" draggable={...}>`(LFn @307902):
// draggable=true 时按下鼠标稍有移动即启动 HTML5 拖拽 —— dragstart 之后
// click 不再派发,点击因此"经常失效"。会话拖拽排序使用频率远低于点击
// 切换会话,按用户指令整体禁用。
//
// 不变量(sessionDragFix.ts 三层防线):
//   ① CSS:-webkit-user-drag:none(Blink 层禁拖);
//   ② dragstart capture 委托:target 在会话项内 → preventDefault(事件层
//      禁拖,React 重渲染不失效);
//   ③ 现有节点 draggable 置 false(属性层兜底)。
//   只拦会话项,不碰其余拖拽;幂等安装。
test("会话列表拖拽禁用:dragstart 被阻断、其余拖拽不受影响", async () => {
  await withDom(({ doc }) => {
    doc.body.innerHTML = `
      <button class="sessionItem_OOQiHg active_OOQiHg" id="s1" draggable="true">会话一</button>
      <button class="sessionItem_OOQiHg" id="s2" draggable="true">会话二</button>
      <img id="other" src="x.png" draggable="true" />`;

    const first = installSessionDragFix(doc);
    assert.equal(first, true, "首次安装应返回 true");
    const second = installSessionDragFix(doc);
    assert.equal(second, false, "重复安装必须幂等(不重复挂监听)");

    // ① 属性层兜底:现有会话项 draggable 置 false
    assert.equal(doc.getElementById("s1")!.getAttribute("draggable"), "false", "会话项 draggable 应被置 false");
    assert.equal(doc.getElementById("s2")!.getAttribute("draggable"), "false");

    // ② 事件层:会话项(含子节点)上的 dragstart 被 preventDefault
    const dispatch = (el: Element) => {
      const ev = new (doc.defaultView as unknown as typeof window).Event("dragstart", {
        bubbles: true,
        cancelable: true,
      });
      el.dispatchEvent(ev);
      return ev;
    };
    assert.equal(
      dispatch(doc.getElementById("s1")!).defaultPrevented,
      true,
      "会话项自身的 dragstart 必须被阻断",
    );
    // 子节点(状态点/时间)冒泡上来的也要拦
    doc.getElementById("s2")!.insertAdjacentHTML("beforeend", `<span class="sessionTime_OOQiHg">2h</span>`);
    assert.equal(
      dispatch(doc.querySelector(".sessionTime_OOQiHg")!).defaultPrevented,
      true,
      "会话项子节点的 dragstart(冒泡)也必须被阻断",
    );
    // 其余元素的拖拽不受影响
    assert.equal(
      dispatch(doc.getElementById("other")!).defaultPrevented,
      false,
      "非会话项的 dragstart 不得被拦(编辑器/输入框拖拽照常)",
    );

    // ③ React 重渲染把 draggable 写回 true:委托层依然拦截
    doc.getElementById("s1")!.setAttribute("draggable", "true");
    assert.equal(
      dispatch(doc.getElementById("s1")!).defaultPrevented,
      true,
      "React 写回 draggable=true 后,dragstart 仍须被委托层拦截",
    );
  });
});

test("会话列表拖拽禁用 CSS:user-drag none 且随主题注入", async () => {
  await withDom(({ doc }) => {
    installObsidianGoldTheme(doc);
    const el = doc.querySelector("#claude-obsidian-gold-theme") as HTMLElement;
    const css = el.textContent || "";
    assert.match(
      css,
      /\.sessionItem_OOQiHg\s*\{[^}]*-webkit-user-drag:\s*none/,
      "主题注入的 CSS 必须对会话项声明 -webkit-user-drag:none",
    );
  });
});

// ═══ 第二十二轮补:draggable 全仓审计契约(2026-11-30)═══
//
// 用户问:「其他模块有没有也开 draggable 的,一起查」。对真实产物
// webview/index.js 全量清点,允许存在的形态(白名单):
//   ① 会话行 draggable: groupingActive && … —— 上轮已由 sessionDragFix
//     运行时三层禁用(CSS user-drag:none + dragstart 委托拦截 + 属性 false);
//   ② actionbar 项 draggable: _options?.draggable —— 可选透传,全仓无调用方
//     传真值,惰性;
//   ③ 渲染链接 draggable="false" —— 官方显式关闭;
//   ④ select 下拉容器 setAttribute("draggable","true") —— 官方自注册
//     DRAG_START 处理器立即 stop,自中和,且是容器不是可点行;
//   ⑤ 属性白名单 draggable: "draggable" —— React 属性表,非用法。
// 字面 draggable:!0 / draggable:true / draggable:"true"(对象字面量直接开拖)
// 一个都不许有;出现任何非白名单形态 = 引擎升级带回新拖拽点,必须人工审。
test("draggable 全仓审计:真实产物中的开启点全部在白名单内", () => {
  const bundle = readRepoSource("webview/index.js");

  // ① 字面开启(对象字面量直接 draggable: true)零容忍
  assert.equal(
    /draggable:\s*!?0\b|draggable:\s*true\b|draggable:\s*"true"/.test(bundle),
    false,
    "bundle 中不得出现字面 draggable:true —— 出现即有新的拖拽点,必须审查是否吞点击",
  );

  // ② setAttribute 开拖只许 select 下拉容器一处(官方自中和)
  const setAttrTrue = bundle.match(/setAttribute\("draggable",\s*"true"\)/g) ?? [];
  assert.ok(
    setAttrTrue.length <= 1,
    `setAttribute("draggable","true") 出现 ${setAttrTrue.length} 处(允许 ≤1:monaco select 下拉,官方自注册 dragstart stop)`,
  );

  // ③ 变量形态逐个对白名单
  const propForms = [...bundle.matchAll(/draggable:\s*([^,;)}]{1,40})/g)].map(
    (m) => m[1].trim(),
  );
  const whitelist = [
    (s: string) => s.startsWith("groupingActive"), // 会话行(sessionDragFix 已禁用)
    (s: string) => s.startsWith("_options?.draggable"), // actionbar 可选透传(全仓无人传真值)
    (s: string) => s === '"draggable"', // React 属性白名单表
  ];
  const offenders = propForms.filter((s) => !whitelist.some((ok) => ok(s)));
  assert.deepEqual(
    offenders,
    [],
    `bundle 出现白名单外的 draggable 形态:${offenders.join(" | ")} —— 审查是否吞点击`,
  );

  // ④ 我们的运行时禁用层必须在场(sessionDragFix 三层)
  assert.match(
    bundle,
    /-webkit-user-drag:\s*none/,
    "sessionDragFix 的 CSS 层(user-drag none)必须在 bundle 中",
  );
  assert.ok(
    bundle.includes('".sessionItem_OOQiHg"') && bundle.includes("dragstart"),
    "sessionDragFix 的 dragstart 委托拦截必须在 bundle 中",
  );
});

// ═══ 第二十二轮三次加固:会话行点击救援(2026-11-30)═══
//
// 用户报告:「经常点击之后橘色那个切换不到点击的」。除拖拽吞 click 外,
// 流式 UI 里 React 重渲染可能在 mousedown 与 mouseup 之间替换行节点 ——
// 两端不在同一节点,浏览器不派发 click,激活不发生。
// sessionDragFix 的点击救援:pointerdown 记录行与坐标,pointerup 后一拍
// 检查 —— 同行落点、位移 <12px、真实 click 未到 → row.click() 补发。
//
// 不变量:
//   ① 事件序列中断(pointerdown+pointerup 无 click)→ 补发恰好一次;
//   ② 真实 click 正常到达 → 不补发(不双发);
//   ③ 位移 ≥12px(拖拽意图)→ 不补发;
//   ④ 落点不在会话行 → 不补发;
//   ⑤ 右键不补发。
test("会话行点击救援:click 缺失时补发、正常时不双发", async () => {
  await withDom(async ({ doc }) => {
    const install = installSessionDragFix(doc);
    assert.ok(install, "救援随 dragfix 一起安装");
    const tick = () => new Promise((r) => setTimeout(r, 10));

    const mk = (id: string) => `
      <button class="sessionItem_OOQiHg" id="${id}" draggable="true">会话 ${id}</button>`;

    // ① 事件序列中断 → 补发恰好一次
    doc.body.innerHTML = mk("r1") + mk("r2");
    const r1 = doc.getElementById("r1")!;
    let clicks = 0;
    r1.addEventListener("click", () => clicks++);
    const press = new (doc.defaultView as unknown as typeof window).MouseEvent("pointerdown", {
      bubbles: true, cancelable: true, button: 0, clientX: 10, clientY: 10,
    });
    r1.dispatchEvent(press);
    // 模拟 React 在 mousedown/mouseup 之间替换节点:先移除再插回同 id 新节点
    r1.remove();
    doc.body.insertAdjacentHTML("afterbegin", mk("r1"));
    const r1b = doc.getElementById("r1")!;
    r1b.addEventListener("click", () => clicks++);
    r1b.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerup", {
        bubbles: true, cancelable: true, button: 0, clientX: 12, clientY: 11
      }),
    );
    await tick();
    assert.equal(clicks, 1, `click 缺失时应恰好补发一次,实际 ${clicks}`);

    // ② 真实 click 正常到达 → 不补发(总数仍 1)
    const r2 = doc.getElementById("r2")!;
    let clicks2 = 0;
    r2.addEventListener("click", () => clicks2++);
    r2.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerdown", {
        bubbles: true, cancelable: true, button: 0, clientX: 5, clientY: 5,
      }),
    );
    r2.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerup", {
        bubbles: true, cancelable: true, button: 0, clientX: 5, clientY: 5
      }),
    );
    r2.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("click", { bubbles: true }),
    );
    await tick();
    assert.equal(clicks2, 1, `真实 click 正常时不得双发,实际 ${clicks2}`);

    // ③ 位移 ≥12px(拖拽意图)→ 不补发
    doc.body.insertAdjacentHTML("beforeend", mk("r3"));
    const r3 = doc.getElementById("r3")!;
    let clicks3 = 0;
    r3.addEventListener("click", () => clicks3++);
    r3.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerdown", {
        bubbles: true, cancelable: true, button: 0, clientX: 0, clientY: 0,
      }),
    );
    r3.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerup", {
        bubbles: true, cancelable: true, button: 0, clientX: 40, clientY: 0
      }),
    );
    await tick();
    assert.equal(clicks3, 0, "位移 ≥12px 是拖拽意图,不得补发");

    // ④ 落点不在会话行 → 不补发;右键 → 不补发
    doc.body.insertAdjacentHTML("beforeend", '<img id="img4" src="x.png" />');
    const img = doc.getElementById("img4")!;
    let clicksR1 = 0;
    doc.getElementById("r1")!.addEventListener("click", () => clicksR1++);
    img.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerdown", {
        bubbles: true, cancelable: true, button: 0, clientX: 1, clientY: 1,
      }),
    );
    img.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerup", {
        bubbles: true, cancelable: true, button: 0, clientX: 1, clientY: 1
      }),
    );
    await tick();
    assert.equal(clicksR1, 0, "落点不在会话行不得补发");
    const r1c = doc.getElementById("r1")!;
    r1c.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerdown", {
        bubbles: true, cancelable: true, button: 2, clientX: 1, clientY: 1,
      }),
    );
    r1c.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerup", {
        bubbles: true, cancelable: true, button: 2, clientX: 1, clientY: 1
      }),
    );
    await tick();
    assert.equal(clicksR1, 0, "右键不得补发");

    // ⑤ 点击行内嵌套按钮 → 不救援外层行，避免误切换会话
    doc.body.insertAdjacentHTML(
      "beforeend",
      '<button class="sessionItem_OOQiHg" id="r5"><span class="t">s5</span><button id="r5-del" type="button">x</button></button>',
    );
    const r5 = doc.getElementById("r5")!;
    const r5Del = doc.getElementById("r5-del")!;
    let clicksR5 = 0;
    r5.addEventListener("click", () => clicksR5++);
    r5Del.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerdown", {
        bubbles: true, cancelable: true, button: 0, clientX: 1, clientY: 1,
      }),
    );
    r5Del.dispatchEvent(
      new (doc.defaultView as unknown as typeof window).MouseEvent("pointerup", {
        bubbles: true, cancelable: true, button: 0, clientX: 1, clientY: 1,
      }),
    );
    await tick();
    assert.equal(clicksR5, 0, "行内嵌套按钮不得触发外层行点击救援");
  });
});
