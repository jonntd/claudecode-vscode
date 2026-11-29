/**
 * AuthScreen —— 登录屏三态分派组件(1:1 转写)。
 *
 * 原版符号(压缩名,行号为 restored/webview/index.pretty.js;round16 曾真身化进
 * placeholders.tsx,随并行会话编辑事故丢失,本文件从原版锚点重新转写):
 *   Vse  @272305-272397 —— 本组件主体:hostUnresponsive → signingIn → baseState 三态分派。
 *   $o   @272280-272303 —— 登录屏样式模块(Eg8KCQ,22 类);真身 webview-src/styles.ts
 *                          的 authDialog(:352),键/值逐字一致,直接 import,不再内联。
 *   gW   @272304        —— 模块级外部 AbortController(浏览器授权流程的跨挂载保留)。
 *   W8n  @272398-272412 —— signingIn 支(Signing in… + Back + Cancel)。
 *   U8n  @272413-272450 —— 网关问句对话框(Dialog 外壳 + shown 分段展示 + Copy)。
 *   V8n  @272451-272536 —— authUrl 支(gatewayCode 资料支 / authUrl 链接支 /
 *                          手动贴码支,后者仅无 gatewayCode 时渲染)。
 *   $8n  @272537-272705 —— baseState 方法选择(welcome-art 暗色判定、forced 预选、
 *                          cliStartError 修复提示、Bedrock/Foundry/Vertex 外链)。
 *   $se  @272706-272713 —— Cancel 按钮(cancel 缺省时渲染 null)。
 *   j8n  @272714-272728 —— 外链图标(SVG path 逐字)。
 *   WIe  @272137-272153 —— 暗色判定 hook(body.vscode-light + MutationObserver)。
 *   G_   @254982-254990 —— Troubleshooting resources 链接($8n 错误块内)。
 *   aa   @266002-266011 —— onAction 链接(href="#",Mb 阻止默认+冒泡)。
 *   dA   @271243-271248 —— logHeaderStateWarning,真身已由并行转写落盘
 *                          recovered/logHeaderStateWarning.tsx,直接 import。
 *   mW/YIt/XIt          —— HostUnresponsiveMessage / hostUnresponsiveMessage /
 *                          HOST_RECOVERED_SIGNIN_MESSAGE,真身 webview-src/
 *                          SmallComponents.tsx:634-661,直接 import。
 *   O5   @266191        —— CopyButton,真身 SmallComponents.tsx:202,直接 import。
 *   rH   @254853(=Vt(zxn) @254821-254853)—— CopyIcon,真身 SmallComponents.tsx:138。
 *   tr   @272172-272277 —— Dialog 对话框外壳,真身 PluginsDialog.tsx:148,直接 import。
 *
 * hooks 对应:B=useState  G=useRef  Z=useEffect(pretty.js:181/178/160);
 *   me=Fragment  m/k=createElement(此处转写为字面 JSX);
 *   Dt @177858=useSignals —— 文件内 declare 全局,运行时由 gh-bridge.ts:23 注入
 *   (store.ts useSignals 的渲染期捕获实现)。
 *
 * 原版引用点:309172 k("div",{className:kl.root,children:[m(_7e,{}),m(Vse,{context:t})]})
 *   与 309825 m("div",{className:la.root,children:m(Vse,{context:t})}) —— AppShell
 *   未认证分支(AppShell.tsx:571 的还原调用点)。context 即 HostContext 全量面。
 *
 * 逐字对齐要点:
 *   - gW 语义:卸载清理时若进度已上报且方法非 gateway(h.current),把控制器换入
 *     gW 保留外部浏览器授权流程;否则 abort。新登录(handleLogin)先 abort 双方。
 *   - login 进度回调带回 (url, gatewayCode),旧控制器的回调被 `u.current !== _` 守卫丢弃。
 *   - $o 无 codeInputContainer 键($o.codeInputContainer === undefined → React 略去
 *     该 form 的 className;webview/index.css 亦无 codeInputContainer_Eg8KCQ)——
 *     1:1 保留缺键行为,经索引签名访问。
 *   - "Signing in…"(U+2026)、按钮/文案/占位符/SVG path 全部逐字。
 */

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactNode } from "react";

import { authDialog } from "../../styles";
import {
  CopyButton,
  CopyIcon,
  HOST_RECOVERED_SIGNIN_MESSAGE,
  HostUnresponsiveMessage,
  hostUnresponsiveMessage,
} from "../SmallComponents";
import { Dialog } from "../PluginsDialog";
import { logHeaderStateWarning } from "./logHeaderStateWarning";
import {
  McpActionLink as ActionLink,
  type McpActionLinkProps as ActionLinkProps,
} from "./McpActionLink";

declare function useSignals(): void;

/** 原 $o @272280-272303(Eg8KCQ)—— 真身 webview-src/styles.ts:352 authDialog。
 *  索引签名类型:原版存在 $o.codeInputContainer 缺键访问(undefined),须保留该访问形态 */
const $o: Record<string, string | undefined> = authDialog;

/** 原 gW @272304 —— 模块级外部 AbortController(卸载时 keepExternal 才换入保留) */
let gW: AbortController | null = null;

/* ════════════════════════════════════════════════════════════════════
 * 类型(context 字段以原版 HostContext 类 @269930-270120 实际读取面为准;
 * gatewayQuestion/gatewaySignInOffered/cliStartError/cliStartErrorCause
 * 在原版是 getter(plain 值),hostUnresponsive/canCloseLogin/authStatus/
 * forcedLoginMethod/assetUris 是 Bn/Le 信号 —— 1:1 区分)
 * ════════════════════════════════════════════════════════════════════ */

export type LoginMethod = "claudeai" | "console" | "gateway";

/** auth_url 进度上报的 gatewayCode 形状(src/bridge/cliBridgeManager.ts:3760) */
export interface AuthGatewayCode {
  detail: string;
  userCode: string;
  verificationUriLabel?: string;
}

/** 网关问句(gatewayLogin.GatewayQuestion + answer 回调;connection.gatewayQuestion getter @269960) */
export interface GatewayQuestionValue {
  state: string;
  shown: string;
  shownLabel: string;
  title: string;
  detail?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** 接受/拒绝问句(answer(!1)/answer(!0);扩展侧以 accept/state/shown 校验) */
  answer: (accept: boolean) => void;
}

/** login 进度快照(原 s({ url: x, gatewayCode: w }) @272334) */
export interface AuthProgress {
  url: string | undefined;
  gatewayCode: AuthGatewayCode | undefined;
}

/** AuthScreen 所读的 context 面(结构兼容宿主 HostContext) */
export interface AuthScreenContext {
  hostUnresponsive: { readonly value: boolean };
  canCloseLogin: { readonly value: boolean };
  gatewayQuestion: GatewayQuestionValue | undefined;
  gatewaySignInOffered: boolean;
  authStatus: { readonly value: { authMethod?: string } | null | undefined };
  forcedLoginMethod: { readonly value: LoginMethod | undefined };
  assetUris: { readonly value: Record<string, { dark?: string; light?: string } | undefined> | undefined };
  cliStartError: string | undefined;
  cliStartErrorCause: string | undefined;
  host: string;
  /** 原 login @270081 —— 注册进度回调(auth_url 到达时回调),返回是否完成登录 */
  login(
    method: LoginMethod,
    onProgress: (url: string | undefined, gatewayCode: AuthGatewayCode | undefined) => void,
    signal?: AbortSignal,
  ): Promise<boolean>;
  submitOAuthCode(code: string): Promise<void>;
  closeLogin(): void;
  openURL(url: string): void;
  openClaudeInTerminal(): void;
}

export interface AuthScreenProps {
  context: AuthScreenContext;
}

/* ════════════════════════════════════════════════════════════════════
 * 本簇内联辅助(recovered/ 目录暂无对应文件;与并行转写文件可能重复,
 * 集成时去重 —— 若出现 recovered/<名>.tsx 应改为从主文件 import)
 * ════════════════════════════════════════════════════════════════════ */

// 与 recovered/useIsDarkTheme.tsx 可能重复,集成时去重
/** 原 WIe @272137-272153 —— 暗色判定(body.vscode-light 反相 + MutationObserver) */
export function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState(true); // 原 [e, t] = B(!0)
  useEffect(() => {
    const update = (): void => {
      const light = document.body.classList.contains("vscode-light"); // 原 o
      setIsDark(!light);
    };
    update();
    const observer = new MutationObserver(update); // 原 i
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return isDark;
}

// 与 recovered/TroubleshootingLink.tsx 可能重复,集成时去重
/** 原 G_ @254982-254990 —— Troubleshooting resources 链接($8n 错误块尾) */
export function TroubleshootingLink(): ReactNode {
  return (
    <a style={{ color: "inherit" }} href="https://code.claude.com/docs/en/vs-code#troubleshooting">
      Troubleshooting resources
    </a>
  );
}

/* ActionLink(原 aa @266002-266012)—— 集成去重(2026-11-17):主定义
 * recovered/McpActionLink.tsx(Mb @265999-266001 + aa,锚点逐字吻合);
 * ActionLinkProps 同形(onAction/className/style/children),顶部 import+re-export。 */
export { ActionLink };
export type { ActionLinkProps };

/** 原 j8n @272714-272728 —— Bedrock/Foundry/Vertex 外链图标(SVG path 逐字) */
export function ExternalLinkIcon(): ReactNode {
  return (
    <svg
      className={$o.externalLinkIcon}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M10 6H6C4.89543 6 4 6.89543 4 8V18C4 19.1046 4.89543 20 6 20H16C17.1046 20 18 19.1046 18 18V14M14 4H20M20 4V10M20 4L10 14"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface CancelButtonProps {
  cancel: (() => void) | undefined;
}

/** 原 $se @272706-272713 —— Cancel 按钮(cancel 缺省 → null,原版字面行为) */
export function CancelButton({ cancel }: CancelButtonProps): ReactNode {
  if (!cancel) return null;
  return (
    <button className={$o.fullWidthButton} onClick={cancel}>
      Cancel
    </button>
  );
}

export interface SigningInStateProps {
  isSigningIn: boolean;
  back: () => void;
  cancel: (() => void) | undefined;
}

/** 原 W8n @272398-272412 —— signingIn 支 */
export function SigningInState({ isSigningIn, back, cancel }: SigningInStateProps): ReactNode {
  if (!isSigningIn) return null;
  return (
    <div className={$o.signingInState}>
      <p>Signing in…</p>
      <button className={$o.fullWidthButton} onClick={back}>
        Back
      </button>
      <CancelButton cancel={cancel} />
    </div>
  );
}

export interface GatewayQuestionDialogProps {
  question: GatewayQuestionValue;
}

/** 原 U8n @272413-272450 —— 网关问句对话框 */
export function GatewayQuestionDialog({ question }: GatewayQuestionDialogProps): ReactNode {
  return (
    <div
      className={$o.question}
      onClickCapture={(event: ReactMouseEvent<HTMLDivElement>) => {
        if (event.detail > 1) event.stopPropagation(); // 双击不再向外冒泡(原字面)
      }}
    >
      <Dialog
        title={question.title}
        onClose={() => question.answer(false)}
        showCloseButton={false}
        closeOnClickOutside={false}
        buttons={[
          { label: question.cancelLabel, onClick: () => question.answer(false) },
          { label: question.confirmLabel, onClick: () => question.answer(true) },
        ]}
      >
        {question.detail !== undefined && <p>{question.detail}</p>}
        <p>{question.shownLabel}</p>
        <div className={$o.authUrlContainer}>
          <div className={`${$o.codeInput} ${$o.questionShown}`}>
            {/* 原 e.shown.match(/[^/.:]*[/.:]?/g)?.map((t, n) => m("span", { children: t }, n)) */}
            {question.shown
              .match(/[^/.:]*[/.:]?/g)
              ?.map((part, index) => (
                <span key={index}>{part}</span>
              ))}
          </div>
          <CopyButton label="Copy" className={$o.questionCopy} getText={() => question.shown} />
        </div>
      </Dialog>
    </div>
  );
}

export interface AuthUrlStateProps {
  authUrl: string | undefined;
  gatewayCode: AuthGatewayCode | undefined;
  oauthCode: string;
  setOauthCode: (code: string) => void;
  handleSubmitOAuthCode: () => void;
  handleCancelLogin: () => void;
  cancel: (() => void) | undefined;
}

/** 原 V8n @272451-272536 —— authUrl 支(gatewayCode 资料 / authUrl 链接 / 手动贴码) */
export function AuthUrlState({
  authUrl,
  gatewayCode,
  oauthCode,
  setOauthCode,
  handleSubmitOAuthCode,
  handleCancelLogin,
  cancel,
}: AuthUrlStateProps): ReactNode {
  return (
    <div className={$o.authUrlState}>
      <h3>Continue in browser</h3>
      {gatewayCode !== undefined && (
        <>
          <p>{gatewayCode.detail}</p>
          <p className={$o.userCode}>{gatewayCode.userCode}</p>
        </>
      )}
      {authUrl !== undefined && (
        <>
          <p>
            {gatewayCode?.verificationUriLabel ?? "If the browser didn't open, visit this URL:"}
          </p>
          <div className={$o.authUrlContainer}>
            <input
              type="text"
              readOnly={true}
              value={authUrl}
              className={$o.authUrlInput}
              onClick={(event) => event.currentTarget.select()}
            />
            <button
              className={$o.copyButton}
              onClick={() => {
                navigator.clipboard.writeText(authUrl);
              }}
              title="Copy to clipboard"
            >
              <CopyIcon className={$o.copyIcon} />
            </button>
          </div>
        </>
      )}
      {gatewayCode === undefined && (
        <>
          <p>Or, paste your authorization code manually:</p>
          {/* 原版 $o 无 codeInputContainer 键($o.codeInputContainer === undefined →
              React 略去 className;webview/index.css 亦无该类)—— 1:1 保留缺键行为 */}
          <form
            className={$o.codeInputContainer}
            onSubmit={(event) => {
              event.preventDefault();
              handleSubmitOAuthCode();
            }}
          >
            <input
              type="text"
              value={oauthCode}
              onChange={(event) => setOauthCode(event.target.value)}
              placeholder="012345"
              className={$o.codeInput}
            />
            <input
              type="submit"
              className={`${$o.fullWidthButton} ${$o.primary}`}
              disabled={!oauthCode.trim()}
              value="Continue"
            />
          </form>
        </>
      )}
      <button className={$o.fullWidthButton} onClick={handleCancelLogin}>
        Back
      </button>
      <CancelButton cancel={cancel} />
    </div>
  );
}

export interface LoginMethodSelectionProps {
  error: string | null;
  isLoggingIn: boolean;
  handleLogin: (method: LoginMethod) => void | Promise<void>;
  cancel: (() => void) | undefined;
  context: AuthScreenContext;
}

/** 原 $8n @272537-272705 —— baseState 方法选择 */
export function LoginMethodSelection({
  error,
  isLoggingIn,
  handleLogin,
  cancel,
  context,
}: LoginMethodSelectionProps): ReactNode {
  const isDark = useIsDarkTheme(); // 原 r = WIe() @272544
  const welcomeArtSrc =
    context.assetUris.value?.["welcome-art"]?.[isDark ? "dark" : "light"] ?? ""; // 原 s @272545
  const preselectedMethod =
    context.authStatus.value?.authMethod === "3p" && context.gatewaySignInOffered
      ? "gateway"
      : context.forcedLoginMethod.value; // 原 a @272546-272549
  const gatewayManagedOnly = preselectedMethod === "gateway" && context.gatewaySignInOffered; // 原 l @272550
  const preselectedNotice =
    preselectedMethod === "claudeai"
      ? "Login method pre-selected: Claude subscription (claude.ai account)"
      : preselectedMethod === "console"
        ? "Login method pre-selected: API usage billing (Anthropic Console)"
        : preselectedMethod === "gateway" && !context.gatewaySignInOffered
          ? "Login is managed by your organization and must be completed in the terminal."
          : null; // 原 c @272551-272558
  return (
    <div className={$o.baseState}>
      <div className={$o.asciiArtContainer}>
        <img alt="Welcome to Claude Code" src={welcomeArtSrc} />
      </div>
      {!gatewayManagedOnly && (
        <p>
          Claude Code can be used with your Claude subscription or billed based on API usage
          through your Console account.
        </p>
      )}
      {context.cliStartError !== undefined && (
        <div className={$o.error}>
          {context.cliStartError}
          {context.host === "vscode" && context.cliStartErrorCause === "program" && (
            <>
              {" "}
              To fix this, reinstall the extension, or set{" "}
              <code>claudeCode.claudeProcessWrapper</code> to a program that runs Claude Code.
            </>
          )}
          {context.host === "vscode" && context.cliStartErrorCause === "wrapper" && (
            <>
              {" "}
              To fix this, set <code>claudeCode.claudeProcessWrapper</code> to a program that runs
              Claude Code.
            </>
          )}
          <br />
          <TroubleshootingLink />
        </div>
      )}
      {preselectedNotice ? (
        <p>
          {preselectedNotice}
          {preselectedMethod === "gateway" && (
            <>
              {" "}
              <ActionLink
                onAction={() => context.openClaudeInTerminal()}
                className={$o.terminalLink}
              >
                Run <code>claude</code> in terminal
              </ActionLink>
            </>
          )}
        </p>
      ) : (
        <p>How do you want to log in?</p>
      )}
      {error && (
        <div className={$o.error}>
          {error}
          <br />
          <TroubleshootingLink />
        </div>
      )}
      <div className={$o.methodSelection}>
        {preselectedMethod !== "console" && preselectedMethod !== "gateway" && (
          <>
            <button
              className={`${$o.fullWidthButton} ${$o.primary}`}
              onClick={() => handleLogin("claudeai")}
              disabled={isLoggingIn}
              title="Use your Claude subscription (Individual, Team, or Enterprise)"
            >
              Claude.ai Subscription
            </button>
            <p className={$o.noteBeneathButton}>
              Use your Claude subscription (Individual, Team, or Enterprise)
            </p>
          </>
        )}
        {preselectedMethod !== "claudeai" && preselectedMethod !== "gateway" && (
          <>
            <button
              className={`${$o.fullWidthButton}${preselectedMethod === "console" ? ` ${$o.primary}` : ""}`}
              onClick={() => handleLogin("console")}
              disabled={isLoggingIn}
            >
              Anthropic Console
            </button>
            <p className={$o.noteBeneathButton}>
              Pay for API usage through your Console account
            </p>
          </>
        )}
        {context.gatewaySignInOffered && (
          <>
            <button
              className={`${$o.fullWidthButton}${preselectedMethod === "gateway" ? ` ${$o.primary}` : ""}`}
              onClick={() => handleLogin("gateway")}
              disabled={isLoggingIn}
            >
              Cloud gateway
            </button>
            <p className={$o.noteBeneathButton}>Sign in to the gateway in your settings</p>
          </>
        )}
        {!gatewayManagedOnly && (
          <>
            <button
              className={`${$o.fullWidthButton}`}
              onClick={() =>
                context.openURL("https://code.claude.com/docs/en/vs-code#use-third-party-providers")
              }
              disabled={isLoggingIn}
            >
              Bedrock, Foundry, or Vertex
              <ExternalLinkIcon />
            </button>
            <p className={$o.noteBeneathButton}>
              Instructions on how to use API keys or third-party providers.
            </p>
          </>
        )}
        <CancelButton cancel={cancel} />
      </div>
    </div>
  );
}

/** 原 Vse @272305-272397 —— 登录屏三态分派组件 */
export function AuthScreen({ context }: AuthScreenProps): ReactNode {
  useSignals(); // 原 Dt() @272306 —— 信号自动订阅(渲染期捕获)
  const [signInInFlight, setSignInInFlight] = useState(false); // 原 [t, n] = B(!1)
  const [error, setError] = useState<string | null>(null); // 原 [i, o] = B(null)
  const [authProgress, setAuthProgress] = useState<AuthProgress | null>(null); // 原 [r, s] = B(null)
  const [oauthCode, setOauthCode] = useState(""); // 原 [a, l] = B("")
  const hostUnresponsive = context.hostUnresponsive.value; // 原 c @272311
  const unresponsiveMessage = hostUnresponsiveMessage(
    signInInFlight,
    context.canCloseLogin.value,
  ); // 原 d = YIt({ signInInFlight: t, overConversation: e.canCloseLogin.value }) @272312
  logHeaderStateWarning(hostUnresponsive, unresponsiveMessage, HOST_RECOVERED_SIGNIN_MESSAGE); // 原 dA(c, d, XIt) @272313
  const controllerRef = useRef<AbortController | null>(null); // 原 u = G(null) @272314
  const keepExternalRef = useRef<boolean>(false); // 原 h = G(!1) @272315 —— 进度已上报且非 gateway → 卸载保留

  useEffect(
    () => () => {
      // 原 @272316-272324 —— 卸载:keepExternal 才把控制器换入 gW 保留,否则 abort
      const controller = controllerRef.current;
      controllerRef.current = null;
      if (controller === null) return;
      if (keepExternalRef.current) gW = controller;
      else controller.abort();
    },
    [],
  );

  async function handleLogin(method: LoginMethod): Promise<void> {
    // 原 p @272325-272344
    controllerRef.current?.abort();
    gW?.abort();
    gW = null;
    const controller = new AbortController(); // 原 _
    controllerRef.current = controller;
    keepExternalRef.current = false;
    setSignInInFlight(true);
    setAuthProgress(null);
    setError(null);
    try {
      await context.login(
        method,
        (url, gatewayCode) => {
          if (controllerRef.current !== controller) return; // 旧控制器回调守卫(原 u.current !== _)
          keepExternalRef.current = method !== "gateway"; // 原 h.current = b !== "gateway"
          setAuthProgress({ url, gatewayCode }); // 原 s({ url: x, gatewayCode: w })
        },
        controller.signal,
      );
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setSignInInFlight(false);
        setAuthProgress(null);
      }
      if (gW === controller) gW = null;
    }
  }

  function handleCancelLogin(): void {
    // 原 f @272345-272348 —— Back/取消:非 keepExternal 才 abort
    if (!keepExternalRef.current) {
      controllerRef.current?.abort();
      controllerRef.current = null;
    }
    setSignInInFlight(false);
    setAuthProgress(null);
    setError(null);
    setOauthCode("");
  }

  const cancel = context.canCloseLogin.value ? () => context.closeLogin() : undefined; // 原 g @272349

  async function handleSubmitOAuthCode(): Promise<void> {
    // 原 y @272350-272360
    if (!oauthCode.trim()) {
      setError("Please enter the OAuth code");
      return;
    }
    try {
      await context.submitOAuthCode(oauthCode.trim());
      setOauthCode("");
      setAuthProgress(null);
      setSignInInFlight(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit OAuth code");
    }
  }

  if (hostUnresponsive) {
    return (
      <div className={$o.container}>
        <div className={$o.hostUnresponsiveState}>
          <HostUnresponsiveMessage message={unresponsiveMessage} />
          <CancelButton cancel={cancel} />
        </div>
      </div>
    );
  }
  if (signInInFlight) {
    return (
      <div className={$o.container}>
        {authProgress ? (
          <AuthUrlState
            authUrl={authProgress.url}
            gatewayCode={authProgress.gatewayCode}
            oauthCode={oauthCode}
            setOauthCode={setOauthCode}
            handleSubmitOAuthCode={handleSubmitOAuthCode}
            handleCancelLogin={handleCancelLogin}
            cancel={cancel}
          />
        ) : (
          <SigningInState isSigningIn={true} back={handleCancelLogin} cancel={cancel} />
        )}
        {context.gatewayQuestion && <GatewayQuestionDialog question={context.gatewayQuestion} />}
      </div>
    );
  }
  return (
    <div className={$o.container}>
      <LoginMethodSelection
        error={error}
        isLoggingIn={signInInFlight}
        handleLogin={handleLogin}
        cancel={cancel}
        context={context}
      />
    </div>
  );
}
