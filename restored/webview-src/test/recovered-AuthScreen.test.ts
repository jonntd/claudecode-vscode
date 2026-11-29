/**
 * recovered-AuthScreen.test —— 语义钉死:AuthScreen 三态分派组件
 * (原 Vse @272305-272397 及同簇 W8n/U8n/V8n/$8n/$se/WIe/j8n/aa/G_,
 * restored/webview/index.pretty.js)。
 *
 * 钉死点:
 *   1. baseState($8n)默认面:welcome-art(暗色变体)+ 介绍文 + 三方法按钮 +
 *      Bedrock 外链(path 逐字)+ 预选注记缺省 + Cancel 只由 canCloseLogin 门控。
 *   2. 预选语义($8n @272546-272558):authStatus.authMethod==="3p" &&
 *      gatewaySignInOffered → gateway(管理态:介绍文/Bedrock 消失,Cloud gateway
 *      带 primary);forcedLoginMethod="console"/"claudeai" 的两条预选注记逐字;
 *      forced gateway 且未 offered → 组织管理文案 + Run claude in terminal 链接,
 *      且三方法按钮全部消失(只剩 Bedrock)。
 *   3. cliStartError 修复提示(@272571-272600):vscode+program / vscode+wrapper
 *      两支文案逐字 + Troubleshooting 链接;host 非 vscode 无修复支。
 *   4. hostUnresponsive 态(@272361-272368):YIt 文案变体由 signInInFlight ×
 *      canCloseLogin 决定;Cancel 同 canCloseLogin 门控。
 *   5. V8n 三支(@272451-272536):gatewayCode 资料支 / authUrl 链接支 / 手动贴码支
 *      (仅无 gatewayCode 时);codeInputContainer 为原版缺键($o 无该键 → form
 *      无 className,CSS 亦无该类)。
 *   6. U8n 网关问句(@272413-272450):Dialog 外壳 + shown 按 /[^/.:]*[/.:]?/g 分段
 *      span + Copy("Copy")+ Deny/Allow 按钮标签逐字。
 *   7. 三态分派与 gW 外部控制器语义(@272304/272316-272344):点击方法 → Signing in…;
 *      进度回调 → authUrl 态;卸载时 keepExternal(已报进度且非 gateway)才把控制器
 *      换入 gW 保留,否则 abort;新登录先 abort gW。
 *   8. 贴码提交(y @272350-272360):空码 → "Please enter the OAuth code";
 *      trim 后提交;成功回 baseState;失败文案逐字。错误在 signingIn 态不可见
 *      (原版 error 只进 $8n)—— Back 后可见。
 *   9. dA 集成点(@272313):false→true 播 YIt 变体;true→false 播 XIt
 *      ("sign-in screen is back" 变体,不是 Wse 的 message-box 变体)。
 *
 * 运行环境:与其他 recovered-*.test 相同(node:test + jsdom setup + React 18 act)。
 * 注意:本组件依赖图经 ./SmallComponents → ./placeholders,而 placeholders.tsx
 * 当前因 53 个丢失定义处于破损基线(本轮工作流的集成阶段统一修复);集成落盘前
 * 可用 esbuild 占位 stub("./placeholders" → SessionList/McpServerFilterInput/Dialog
 * 空组件)单独打包本文件验证 —— 本文件落盘时已在该方式下全绿(见提交说明)。
 */

import "./setup";
import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import type { ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";

import {
  announcementText,
  clearAnnouncements,
  holdAnnouncements,
  releaseAnnouncements,
  __announcementQueue,
} from "../announce";
import {
  AuthScreen,
  AuthUrlState,
  GatewayQuestionDialog,
  SigningInState,
} from "../components/recovered/AuthScreen";
import type { AuthGatewayCode, AuthScreenContext, LoginMethod } from "../components/recovered/AuthScreen";
import {
  HOST_RECOVERED_SIGNIN_MESSAGE,
} from "../components/SmallComponents";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// React async act 的 enqueueTask 在 Node 端走 MessageChannel(port 永不关闭 → 事件循环
// 无法排空,node --test 报 "Promise resolution is still pending" 并挂起)。此处提供一个
// setImmediate 等价实现(端口随调用即排空)—— 语义等价,测试进程可正常退出。
// 必须先于任何 act(async) 调用生效。
class __ShimMessagePort {
  onmessage: ((ev: unknown) => void) | null = null;
  postMessage: (data: unknown) => void = () => {}; // 构造时接到对端
  close(): void {}
}
class __ShimMessageChannel {
  port1 = new __ShimMessagePort();
  port2 = new __ShimMessagePort();
  constructor() {
    const wire = (
      from: __ShimMessagePort,
      to: __ShimMessagePort,
    ): void => {
      from.postMessage = (data: unknown): void => {
        setImmediate(() => {
          if (to.onmessage) to.onmessage({ data });
        });
      };
    };
    wire(this.port1, this.port2); // port2.postMessage → port1.onmessage(act 的用法)
    wire(this.port2, this.port1);
  }
  postMessage(): void {}
}
(globalThis as Record<string, unknown>).MessageChannel = __ShimMessageChannel;

// setup.ts 未垫 MutationObserver(WIe @272137 的 effect 与 Spinner 同款依赖);
// 真渲染(createRoot+act)会执行 effect,此处从 jsdom window 补挂到全局。
if (typeof (globalThis as Record<string, unknown>).MutationObserver === "undefined") {
  (globalThis as Record<string, unknown>).MutationObserver = (window as unknown as {
    MutationObserver: unknown;
  }).MutationObserver;
}

/* ── ctx 工厂(字段以原版 HostContext 读取面为准;信号面用可变 {value} 镜像) ── */

interface CtxOver {
  hostUnresponsive?: boolean;
  canCloseLogin?: boolean;
  gatewayQuestion?: AuthScreenContext["gatewayQuestion"];
  gatewaySignInOffered?: boolean;
  authMethod?: string;
  forcedLoginMethod?: LoginMethod | undefined;
  assetUris?: Record<string, { dark?: string; light?: string } | undefined>;
  cliStartError?: string | undefined;
  cliStartErrorCause?: string | undefined;
  host?: string;
  login?: AuthScreenContext["login"];
  submitOAuthCode?: AuthScreenContext["submitOAuthCode"];
  closeLogin?: () => void;
}

function makeCtx(over: CtxOver = {}): AuthScreenContext {
  return {
    hostUnresponsive: { value: over.hostUnresponsive ?? false },
    canCloseLogin: { value: over.canCloseLogin ?? false },
    gatewayQuestion: over.gatewayQuestion,
    gatewaySignInOffered: over.gatewaySignInOffered ?? true,
    authStatus: { value: over.authMethod ? { authMethod: over.authMethod } : null },
    forcedLoginMethod: { value: over.forcedLoginMethod },
    assetUris: {
      value: over.assetUris ?? { "welcome-art": { dark: "/art-dark.png", light: "/art-light.png" } },
    },
    cliStartError: over.cliStartError,
    cliStartErrorCause: over.cliStartErrorCause,
    host: over.host ?? "vscode",
    login: over.login ?? (async () => true),
    submitOAuthCode: over.submitOAuthCode ?? (async () => {}),
    closeLogin: over.closeLogin ?? (() => {}),
    openURL: () => {},
    openClaudeInTerminal: () => {},
  } as AuthScreenContext;
}

const render = (element: ReactElement): string => renderToStaticMarkup(element);
const el = (props: { context: AuthScreenContext }): ReactElement =>
  createElement(AuthScreen, props);

/* ── 1. baseState 默认面 ── */

test("baseState 默认:介绍文/三方法按钮/Bedrock 外链/welcome-art 暗变体;无 Cancel", () => {
  const html = render(el({ context: makeCtx() }));
  assert.ok(html.includes('class="asciiArtContainer_Eg8KCQ"'), "ascii art 容器类");
  assert.ok(html.includes('alt="Welcome to Claude Code"'), "img alt 逐字");
  assert.ok(html.includes('src="/art-dark.png"'), "WIe 默认暗色 → dark 变体");
  assert.ok(
    html.includes(
      "Claude Code can be used with your Claude subscription or billed based on API usage through your Console account.",
    ),
    "介绍文逐字 @272568",
  );
  assert.ok(html.includes("How do you want to log in?"), "无预选注记 → 问句 @272622");
  assert.ok(
    html.includes("Claude.ai Subscription") &&
      html.includes("Use your Claude subscription (Individual, Team, or Enterprise)"),
    "claudeai 按钮 + 注记逐字 @272641",
  );
  assert.ok(html.includes("Anthropic Console"), "console 按钮 @272658");
  assert.ok(html.includes("Pay for API usage through your Console account"), "@272662");
  assert.ok(html.includes("Cloud gateway"), "gateway 按钮 @272673");
  assert.ok(html.includes("Sign in to the gateway in your settings"), "@272677");
  assert.ok(html.includes("Bedrock, Foundry, or Vertex"), "@272691");
  assert.ok(
    html.includes(
      "Instructions on how to use API keys or third-party providers.",
    ),
    "@272695",
  );
  assert.ok(
    html.includes(
      'd="M10 6H6C4.89543 6 4 6.89543 4 8V18C4 19.1046 4.89543 20 6 20H16C17.1046 20 18 19.1046 18 18V14M14 4H20M20 4V10M20 4L10 14"',
    ),
    "外链图标 SVG path 逐字 @272723",
  );
  assert.ok(!html.includes(">Cancel<"), "canCloseLogin=false → $se 返回 null @272707");
});

test("baseState:canCloseLogin=true → Cancel 按钮(g $272349 → $se @272706)", () => {
  const html = render(el({ context: makeCtx({ canCloseLogin: true }) }));
  assert.ok(html.includes(">Cancel<"), "Cancel 出现");
});

/* ── 2. 预选语义 ── */

test("预选:authMethod=3p + offered → gateway 管理态(介绍文/Bedrock 消失,gateway primary)", () => {
  const html = render(el({ context: makeCtx({ authMethod: "3p" }) }));
  assert.ok(
    !html.includes("Claude Code can be used with your Claude subscription"),
    "l=true → 介绍文隐藏 @272566",
  );
  assert.ok(!html.includes("Bedrock, Foundry, or Vertex"), "Bedrock 隐藏 @272681");
  assert.ok(html.includes("How do you want to log in?"), "offered 时 c=null → 问句 @272601");
  const gw = html.match(/<button class="fullWidthButton_Eg8KCQ primary_Eg8KCQ">Cloud gateway</);
  assert.ok(gw, "gateway 按钮 primary @272670");
  assert.ok(!html.includes("Claude.ai Subscription"), "claudeai 按钮消失 @272631");
  assert.ok(!html.includes("Anthropic Console"), "console 按钮消失 @272650");
});

test("预选:forcedLoginMethod=console → 注记逐字 + console primary;claudeai 按钮消失", () => {
  const html = render(el({ context: makeCtx({ forcedLoginMethod: "console" }) }));
  assert.ok(
    html.includes("Login method pre-selected: API usage billing (Anthropic Console)"),
    "@272555",
  );
  assert.ok(
    html.includes('<button class="fullWidthButton_Eg8KCQ primary_Eg8KCQ">Anthropic Console</button>'),
    "console primary @272655",
  );
  assert.ok(!html.includes("Claude.ai Subscription"), "@272631 a!==console false → 隐藏");
});

test("预选:forcedLoginMethod=claudeai → 注记逐字", () => {
  const html = render(el({ context: makeCtx({ forcedLoginMethod: "claudeai" }) }));
  assert.ok(
    html.includes("Login method pre-selected: Claude subscription (claude.ai account)"),
    "@272553",
  );
});

test("预选:forced gateway 且未 offered → 组织管理文案 + Run claude in terminal;只剩 Bedrock", () => {
  const html = render(
    el({ context: makeCtx({ forcedLoginMethod: "gateway", gatewaySignInOffered: false }) }),
  );
  assert.ok(
    html.includes(
      "Login is managed by your organization and must be completed in the terminal.",
    ),
    "@272557",
  );
  assert.ok(
    html.includes('class="terminalLink_Eg8KCQ"') && html.includes("Run <code>claude</code> in terminal"),
    "aa 终端链接 @272609-272617",
  );
  assert.ok(html.includes("Bedrock, Foundry, or Vertex"), "l=false → Bedrock 仍在 @272681");
  assert.ok(!html.includes("Claude.ai Subscription"), "@272631");
  assert.ok(!html.includes("Anthropic Console"), "@272650");
  assert.ok(!html.includes("Cloud gateway"), "未 offered → gateway 按钮消失 @272666");
});

/* ── 3. cliStartError ── */

test("cliStartError:vscode+program 修复提示逐字 + Troubleshooting 链接", () => {
  const html = render(
    el({ context: makeCtx({ cliStartError: "spawn ENOENT", cliStartErrorCause: "program" }) }),
  );
  assert.ok(html.includes("spawn ENOENT"), "错误正文原样渲染 @272575");
  assert.ok(
    html.includes(
      "To fix this, reinstall the extension, or set <code>claudeCode.claudeProcessWrapper</code> to a program that runs Claude Code.",
    ),
    "@272580-272584",
  );
  assert.ok(!html.includes("To fix this, set <code>"), "wrapper 支不出现");
  assert.ok(
    html.includes('href="https://code.claude.com/docs/en/vs-code#troubleshooting"') &&
      html.includes("Troubleshooting resources"),
    "G_ @254982",
  );
});

test("cliStartError:vscode+wrapper 修复提示逐字;host 非 vscode 无修复支", () => {
  const html = render(
    el({ context: makeCtx({ cliStartError: "spawn failed", cliStartErrorCause: "wrapper" }) }),
  );
  assert.ok(
    html.includes(
      "To fix this, set <code>claudeCode.claudeProcessWrapper</code> to a program that runs Claude Code.",
    ),
    "@272592-272594",
  );
  assert.ok(!html.includes("reinstall the extension"), "program 支不出现");
  const other = render(
    el({
      context: makeCtx({ host: "other", cliStartError: "spawn failed", cliStartErrorCause: "program" }),
    }),
  );
  assert.ok(!other.includes("To fix this"), "host!=='vscode' → 无修复支 @272576");
});

/* ── 4. hostUnresponsive 态 ── */

test("hostUnresponsive:YIt 文案变体(signInInFlight=false × overConversation)+ Cancel 门控", () => {
  const overConversation = render(el({ context: makeCtx({ hostUnresponsive: true, canCloseLogin: true }) }));
  assert.ok(
    overConversation.includes(
      "Claude Code stopped responding in this tab, usually because the editor restarted its extensions. If this notice is still here after a minute, close this tab and reopen the conversation from the session list in the Claude Code sidebar.",
    ),
    "overConversation=true → ZIt 变体 @272082-272085",
  );
  assert.ok(overConversation.includes(">Cancel<"), "canCloseLogin → Cancel");

  const notOver = render(el({ context: makeCtx({ hostUnresponsive: true, canCloseLogin: false }) }));
  assert.ok(
    notOver.includes(
      "If this notice is still here after a minute, close this tab and sign in from the Claude Code sidebar.",
    ),
    "overConversation=false → 登录侧变体 @272084",
  );
  assert.ok(!notOver.includes(">Cancel<"), "canCloseLogin=false → 无 Cancel");
  assert.ok(
    !notOver.includes("How do you want to log in?"),
    "hostUnresponsive 态不分派 baseState @272361",
  );
});

/* ── 5. V8n 三支 ── */

test("V8n authUrl 支:回退文案/只读输入/复制按钮/手动贴码表单(缺键 form 无 className)", () => {
  const html = render(
    createElement(AuthUrlState, {
      authUrl: "https://claude.ai/oauth/authorize",
      gatewayCode: undefined,
      oauthCode: "",
      setOauthCode: () => {},
      handleSubmitOAuthCode: () => {},
      handleCancelLogin: () => {},
      cancel: undefined,
    }),
  );
  assert.ok(html.includes("Continue in browser"), "@272463");
  assert.ok(
    html.includes("If the browser didn&#x27;t open, visit this URL:"),
    "verificationUriLabel 缺省回退 @272477(SSR 中 ' 转义为 &#x27;)",
  );
  assert.ok(html.includes('readonly=""') && html.includes('value="https://claude.ai/oauth/authorize"'), "只读输入 @272482-272486");
  assert.ok(html.includes('title="Copy to clipboard"'), "@272494");
  assert.ok(html.includes("Or, paste your authorization code manually:"), "@272504");
  assert.ok(html.includes('placeholder="012345"'), "@272515");
  assert.ok(html.includes('value="Continue"'), "@272522");
  assert.ok(html.includes('disabled=""'), "空码 → Continue disabled @272521");
  // 原版 $o 无 codeInputContainer 键 → className 为 undefined → React 略去该属性
  assert.ok(!html.includes("codeInputContainer"), "缺键 1:1:form 无 className");
  assert.ok(!html.includes('class="undefined"'), "缺键 1:1:不出现字面 undefined 类");
  assert.ok(html.includes(">Back<"), "@272531");
});

test("V8n gatewayCode 支:detail/userCode + verificationUriLabel 透传;无 gatewayCode 时才出贴码表单", () => {
  const gw: AuthGatewayCode = {
    detail: "Enter the code shown in your terminal",
    userCode: "ABCD-EFGH",
    verificationUriLabel: "Open this link:",
  };
  const html = render(
    createElement(AuthUrlState, {
      authUrl: "https://x",
      gatewayCode: gw,
      oauthCode: "",
      setOauthCode: () => {},
      handleSubmitOAuthCode: () => {},
      handleCancelLogin: () => {},
      cancel: undefined,
    }),
  );
  assert.ok(html.includes("Enter the code shown in your terminal"), "@272467");
  assert.ok(html.includes('class="userCode_Eg8KCQ">ABCD-EFGH</p>'), "@272468");
  assert.ok(html.includes("Open this link:"), "verificationUriLabel 透传 @272476");
  assert.ok(!html.includes("Or, paste your authorization code manually:"), "gatewayCode 非空 → 无贴码支 @272501");
});

test("V8n isSigningIn=false → null(W8n @272399 原版字面行为)", () => {
  const html = render(
    createElement(SigningInState, { isSigningIn: false, back: () => {}, cancel: undefined }),
  );
  assert.equal(html, "");
  const on = render(
    createElement(SigningInState, { isSigningIn: true, back: () => {}, cancel: undefined }),
  );
  assert.ok(on.includes("Signing in…"), "@272403(U+2026)");
  assert.ok(on.includes(">Back<"), "@272407");
  assert.ok(!on.includes(">Cancel<"), "cancel 缺省 → 无 Cancel");
});

/* ── 6. U8n 网关问句 ── */

test("U8n:Dialog 外壳 + shown 分段 + Copy/Deny/Allow 标签逐字", () => {
  const answers: boolean[] = [];
  const html = render(
    createElement(GatewayQuestionDialog, {
      question: {
        state: "st",
        shown: "ABCD-EFGH",
        shownLabel: "Enter this code in your terminal",
        title: "Authorize access",
        detail: "Details here",
        confirmLabel: "Allow",
        cancelLabel: "Deny",
        answer: (accept) => answers.push(accept),
      },
    }),
  );
  assert.ok(html.includes("Authorize access"), "title @272420");
  assert.ok(html.includes("Details here"), "detail 支 @272429");
  assert.ok(html.includes("Enter this code in your terminal"), "shownLabel @272430");
  assert.ok(html.includes('class="codeInput_Eg8KCQ questionShown_Eg8KCQ"'), "@272435");
  assert.ok(html.includes("<span>ABCD-EFGH</span>"), "shown 分段(尾空段 React 不渲染文本)");
  assert.ok(html.includes('title="Copy"') && html.includes('class="copyButton_CEmTFw questionCopy_Eg8KCQ"'), "O5 Copy @272440-272444");
  assert.ok(html.includes(">Deny</button>") && html.includes(">Allow</button>"), "按钮标签 @272425-272426");
  // showCloseButton/closeOnClickOutside 关闭 → 无右上关闭钮;此处钉外壳标记
  assert.ok(html.includes('role="dialog"'), "Dialog 外壳(tr @272172)");
  assert.equal(answers.length, 0, "SSR 不触发 answer");
});

/* ── 7. 三态分派 + gW 外部控制器语义(真渲染) ── */

type Handle = ReturnType<typeof createRoot>;

function mountWithContext(context: AuthScreenContext): { root: Handle; container: HTMLDivElement } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(el({ context }));
  });
  return { root, container };
}

function unmount(h: { root: Handle; container: HTMLDivElement }): void {
  act(() => {
    h.root.unmount();
  });
  h.container.remove();
}

function clickButton(container: HTMLDivElement, text: string): void {
  const buttons = Array.from(container.querySelectorAll("button"));
  const target = buttons.find((b) => b.textContent === text);
  assert.ok(target, `找不到按钮「${text}」`);
  act(() => {
    target.click();
  });
}

interface LoginCapture {
  method: LoginMethod;
  signal: AbortSignal;
  progress: (url: string | undefined, gatewayCode: AuthGatewayCode | undefined) => void;
}

test("分派:点击 Claude.ai Subscription → Signing in…;进度回调 → authUrl 态;卸载保留外部控制器", () => {
  let captured: LoginCapture | undefined;
  const context = makeCtx({
    login: (async (method, onProgress, signal) => {
      captured = { method, signal: signal as AbortSignal, progress: onProgress };
      // 挂起,模拟外部授权进行中;abort 时以 AbortError 结算(测试卫生)
      return new Promise<boolean>((resolve, reject) => {
        const onAbort = (): void => reject(new DOMException("The operation was aborted.", "AbortError"));
        signal!.addEventListener("abort", onAbort, { once: true });
        setTimeout(() => resolve(true), 250); // 测试卫生兜底:keepExternal 场景永不 abort
      });
    }) as AuthScreenContext["login"],
  });
  const h = mountWithContext(context);
  try {
    clickButton(h.container, "Claude.ai Subscription");
    assert.equal(captured?.method, "claudeai", "handleLogin('claudeai') @272637");
    assert.ok(
      h.container.innerHTML.includes("Signing in…") && h.container.innerHTML.includes(">Back<"),
      "无进度 → W8n @272383",
    );
    assert.ok(
      !h.container.innerHTML.includes("How do you want to log in?"),
      "signInInFlight 态不分派 baseState @272369",
    );

    // 进度上报(auth_url 到达):url + 无 gatewayCode → V8n(authUrl 支 + 手动贴码支)
    const signal1 = captured!.signal;
    act(() => {
      captured!.progress("https://claude.ai/oauth/authorize", undefined);
    });
    const html = h.container.innerHTML;
    assert.ok(html.includes("Continue in browser"), "r 非空 → V8n @272374");
    assert.ok(html.includes('value="https://claude.ai/oauth/authorize"'), "@272485");
    assert.ok(html.includes("Or, paste your authorization code manually:"), "gatewayCode=undefined → 贴码支");

    // 卸载:进度已上报且方法非 gateway → keepExternal → 控制器换入 gW,不 abort
    unmount(h);
    assert.equal(signal1.aborted, false, "keepExternal → gW 保留 @272320");

    // 新实例登录:gW?.abort() → 旧外部控制器被中止(@272326)
    let captured2: LoginCapture | undefined;
    const context2 = makeCtx({
      login: (async (method, onProgress, signal) => {
        captured2 = { method, signal: signal as AbortSignal, progress: onProgress };
        // abort 时以 AbortError 结算;250ms 兜底,避免 node --test 报 pending promise
        return new Promise<boolean>((resolve, reject) => {
          const onAbort = (): void => reject(new DOMException("The operation was aborted.", "AbortError"));
          signal!.addEventListener("abort", onAbort, { once: true });
          setTimeout(() => resolve(true), 250);
        });
      }) as AuthScreenContext["login"],
    });
    const h2 = mountWithContext(context2);
    clickButton(h2.container, "Claude.ai Subscription");
    assert.equal(signal1.aborted, true, "新登录 abort gW @272326");
    unmount(h2); // B 无进度上报 → keepExternal=false → 自身控制器 abort
    assert.equal(captured2!.signal.aborted, true, "无进度 → 卸载 abort @272321");
  } finally {
    if (h.container.isConnected) unmount(h);
  }
});

test("分派:gateway 方法卸载 → 立即 abort(keepExternal 仅非 gateway)", () => {
  let captured: LoginCapture | undefined;
  const context = makeCtx({
    login: (async (method, onProgress, signal) => {
      captured = { method, signal: signal as AbortSignal, progress: onProgress };
      return new Promise<boolean>((resolve, reject) => {
        const onAbort = (): void => reject(new DOMException("The operation was aborted.", "AbortError"));
        signal!.addEventListener("abort", onAbort, { once: true });
        setTimeout(() => resolve(true), 250); // 测试卫生兜底:keepExternal 场景永不 abort
      });
    }) as AuthScreenContext["login"],
  });
  const h = mountWithContext(context);
  try {
    clickButton(h.container, "Cloud gateway");
    assert.equal(captured?.method, "gateway", "@272671");
    const signal = captured!.signal;
    // gateway 的进度回调把 keepExternal 置 false(@272334 h.current = b !== "gateway")
    act(() => {
      captured!.progress(undefined, { detail: "d", userCode: "ABCD-EFGH" });
    });
    assert.ok(h.container.innerHTML.includes("ABCD-EFGH"), "gatewayCode 支渲染 @272374");
    unmount(h);
    assert.equal(signal.aborted, true, "非 keepExternal → 卸载 abort @272321");
  } finally {
    if (h.container.isConnected) unmount(h);
  }
});

test("分派:Back → 回 baseState 且状态复位;canCloseLogin → Cancel 关闭登录", () => {
  let progress: ((url: string | undefined, gatewayCode: AuthGatewayCode | undefined) => void) | undefined;
  let loginClosed = false;
  const context = makeCtx({
    canCloseLogin: true,
    login: (async (_method, onProgress, signal) => {
      progress = onProgress;
      return new Promise<boolean>((resolve, reject) => {
        const onAbort = (): void => reject(new DOMException("The operation was aborted.", "AbortError"));
        signal!.addEventListener("abort", onAbort, { once: true });
        setTimeout(() => resolve(true), 250); // 测试卫生兜底
      });
    }) as AuthScreenContext["login"],
    closeLogin: () => {
      loginClosed = true;
    },
  });
  const h = mountWithContext(context);
  try {
    clickButton(h.container, "Claude.ai Subscription");
    act(() => {
      progress!("https://x", undefined);
    });
    clickButton(h.container, "Back"); // f @272345:abort + 复位
    assert.ok(
      h.container.innerHTML.includes("How do you want to log in?"),
      "Back → baseState @272387",
    );
    assert.ok(!h.container.innerHTML.includes("Continue in browser"), "authProgress 复位");

    // Cancel:canCloseLogin=true → g 存在 → closeLogin
    clickButton(h.container, "Cancel");
    assert.equal(loginClosed, true, "g → context.closeLogin() @272349");
  } finally {
    unmount(h);
  }
});

/* ── 8. 贴码提交 ── */

function setNativeValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
  if (setter) setter.call(input, value);
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
}

test("贴码提交:空码错误文案;trim 提交;成功回 baseState;失败态保持(错误文案在 signingIn 态不可见,Back 复位时被 o(null) 清除 —— 原版 @272347)", async () => {
  const submitted: string[] = [];
  let failNext = false;
  let progress: ((url: string | undefined, gatewayCode: AuthGatewayCode | undefined) => void) | undefined;
  const context = makeCtx({
    login: (async (_method, onProgress, signal) => {
      progress = onProgress;
      // 测试卫生:abort 时以 AbortError 结算;250ms 兜底结算,避免 node --test 挂起
      return new Promise<boolean>((resolve, reject) => {
        const onAbort = (): void => reject(new DOMException("The operation was aborted.", "AbortError"));
        signal!.addEventListener("abort", onAbort, { once: true });
        setTimeout(() => resolve(true), 250);
      });
    }) as AuthScreenContext["login"],
    submitOAuthCode: (async (code) => {
      submitted.push(code);
      if (failNext) throw new Error("bad code");
    }) as AuthScreenContext["submitOAuthCode"],
  });
  const h = mountWithContext(context);
  try {
    clickButton(h.container, "Claude.ai Subscription");
    act(() => {
      progress!("https://x", undefined);
    });
    const form = h.container.querySelector("form") as HTMLFormElement;

    // 空码提交 → setError("Please enter the OAuth code")(@272352);signingIn 态错误不可见(@272387 error 只进 $8n)
    act(() => {
      form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    });
    assert.ok(!h.container.innerHTML.includes("Please enter the OAuth code"), "错误在 signingIn 态不可见(原版字面)");
    assert.ok(h.container.innerHTML.includes("Continue in browser"), "仍处 authUrl 态");

    // 输入码 → Continue 可用 → 提交 trim 值;成功 → baseState
    const codeInput = form.querySelector('input[type="text"]') as HTMLInputElement;
    act(() => {
      setNativeValue(codeInput, "  abc123  ");
    });
    const submit = form.querySelector('input[type="submit"]') as HTMLInputElement;
    assert.ok(!submit.disabled, "非空 → 可提交 @272521");
    await act(async () => {
      submit.click();
    });
    assert.deepEqual(submitted, ["abc123"], "trim 后提交 @272356");
    assert.ok(
      h.container.innerHTML.includes("How do you want to log in?"),
      "成功 → 复位回 baseState @272356",
    );

    // 失败:重新登录 → 输入 → 提交 → signInInFlight 保持(仍在 authUrl 态);
    // 错误文案在 signingIn 态不可见;Back 复位时 o(null) 把 error 清空 —— 原版文案
    // "Failed to submit OAuth code"(@272358)在本 UI 无可见出口(1:1 怪癖,钉死)
    clickButton(h.container, "Claude.ai Subscription");
    act(() => {
      progress!("https://x", undefined);
    });
    failNext = true;
    const form2 = h.container.querySelector("form") as HTMLFormElement;
    const codeInput2 = form2.querySelector('input[type="text"]') as HTMLInputElement;
    act(() => {
      setNativeValue(codeInput2, "wrong");
    });
    await act(async () => {
      (form2.querySelector('input[type="submit"]') as HTMLInputElement).click();
    });
    assert.ok(h.container.innerHTML.includes("Continue in browser"), "失败仍处 signingIn 态 @272358");
    clickButton(h.container, "Back");
    assert.ok(
      h.container.innerHTML.includes("How do you want to log in?") &&
        !h.container.innerHTML.includes("Failed to submit OAuth code"),
      "Back 复位回 baseState 且 o(null) 清 error(@272347)—— 失败文案无可见出口",
    );
  } finally {
    unmount(h);
  }
});

/* ── 9. dA 集成点(hostUnresponsive 翻转播报) ── */

function resetAnnounce(): void {
  releaseAnnouncements();
  clearAnnouncements();
  announcementText.value = "";
}

test("dA 集成:hostUnresponsive false→true 播 YIt 变体;true→false 播 XIt(sign-in screen 变体)", () => {
  resetAnnounce();
  const hostUnresponsive = { value: false };
  const context = makeCtx();
  (context as { hostUnresponsive: { value: boolean } }).hostUnresponsive = hostUnresponsive;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(el({ context }));
  });
  try {
    // 首调 false:reporter 基线 → 静默
    assert.equal(announcementText.value, "");
    assert.deepEqual([...__announcementQueue()], []);

    // false → true:播 YIt(false,false)变体(非 signInInFlight、非 overConversation)
    act(() => {
      hostUnresponsive.value = true;
      root.render(el({ context }));
    });
    assert.equal(
      announcementText.value,
      "Claude Code stopped responding in this tab, usually because the editor restarted its extensions. If this notice is still here after a minute, close this tab and sign in from the Claude Code sidebar.",
      "dA(c, d, XIt) 的 warn 侧 = YIt 变体 @272312-272313",
    );
    holdAnnouncements(); // 冻结泵:恢复文积压队列逐字断言

    // true → false:播 XIt —— 必须是"sign-in screen"变体,不是 Wse 的 message-box 变体
    act(() => {
      hostUnresponsive.value = false;
      root.render(el({ context }));
    });
    assert.deepEqual(
      [...__announcementQueue()],
      [HOST_RECOVERED_SIGNIN_MESSAGE],
      "ok 侧 = XIt @272313(XIt @272087)",
    );
    assert.equal(
      HOST_RECOVERED_SIGNIN_MESSAGE,
      "Claude Code is responding again in this tab, and the sign-in screen is back.",
      "XIt 文案逐字 @272087",
    );
  } finally {
    resetAnnounce();
    act(() => {
      root.unmount();
    });
    container.remove();
  }
});
