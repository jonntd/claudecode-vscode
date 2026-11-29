/**
 * 错误 message 重写（Ibe/Pbe，保留 stack 帧）+ 远程/桌面会话检测（KP/fb）+
 * AsyncLocalStorage cwd 上下文（Md/XC/cg/qP）+ macOS 缺 Xcode 的 git 检测（ZK/YP）+
 * git 仓库根类（$be/JC）。
 *
 * 来源：vendor/bundle.pretty.js 22675-22823
 *   - 22675-22677   Obe 模块 init（依赖 Zt）。
 *   - 22678-22705   wFt/CFt：stack 头部（"Name: message" 首行）定位与剥离。
 *   - 22706-22719   Pbe：把新 message 写回错误对象，stack 保留头部以外的帧。
 *   - 22720-22722   Ibe 模块 init（依赖 Obe）。
 *   - 22724-22733   Dbe（空占位）、xFt（mie().remote）、fb（hie() || xFt() !== null）、KP 模块 init。
 *   - 22735-22774   Nbe/kFt/XC/cg/qP/Mbe/VK/RFt + Md 模块 init
 *                   （Lbe = require("async_hooks")，TFt = new AsyncLocalStorage()）。
 *   - 22775-22796   YP：macOS 上 git 指向 /usr/bin/git 且无 Xcode/CLT 时的检测；
 *                   YK：用户提示文案；ZK 模块 init（fs/path）。
 *   - 22798-22823   JC 仓库根类、Ube git spawn 选项（剔除 OLD?PWD）、Fbe 常量、$be 模块 init（path）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   wFt → getStackWithoutHeader      CFt → findStackHeaderLength
 *   Pbe → rewriteErrorMessage        Ibe → 本文件（错误重写）
 *   Dbe → noopDesktopSessionInit（空占位）
 *   xFt → getRemoteSessionInfo       fb  → isRemoteOrDesktopSession
 *   KP  → 本文件（远程/桌面会话检测）
 *   Nbe → hasAsyncCallContext        kFt → resolveWorkUnitCwd
 *   XC  → getCwdOrNull               cg  → getCwdWithFallback
 *   qP  → getCwdUnlessRemote         Mbe → walkActiveCallFrame
 *   VK  → getWorkUnitContext         RFt → findRootCallContext
 *   Lbe → async_hooks（import）      TFt → workUnitStorage
 *   Md  → 本文件（cwd 上下文）
 *   YP  → isMacGitMissingXcodeTools  YK  → MAC_GIT_MISSING_XCODE_MESSAGE
 *   ZK  → 本文件（fs/path import）
 *   JC  → RepositoryRoot             Ube → buildGitSpawnOptions
 *   mb  → path（import）             Fbe → FOUND_REPOSITORY_GIT_ENV
 *   $be → 本文件（仓库根类）
 *
 * 注入点（跨批次符号，本地最小实现 + TODO(接线)）：
 *   mie → getSurfaceCaps（bundle 5350-5352：Zl().surfaceCapabilities.caps()；
 *         默认返回 src/core/surfaceCaps.DEFAULT_SURFACE_CAPS，即本地会话面）
 *   hie → isRemoteWorkspace（bundle 5353-5355：caps().workspace === "remote"，经注入的 getSurfaceCaps 实现）
 *   die → getProjectCwd（bundle 5335-5337：Ch(Zl()).cwd）
 *   Ah  → getOriginalCwdOrNull（bundle 5331-5333）
 *   xh  → getOriginalCwd（bundle 5328-5330）
 *   Koe → isNoWorkingDirError（src/core/noWorkingDirError.ts 已还原，直接 import）
 */

import { AsyncLocalStorage } from "async_hooks";
import * as fs from "fs";
import * as path from "path";

import { isNoWorkingDirError } from "../core/noWorkingDirError";
import { DEFAULT_SURFACE_CAPS, type SurfaceCaps } from "../core/surfaceCaps";

/* ------------------------------------------------------------------ */
/* 注入点（跨批次符号，本地最小实现 + TODO(接线)）                      */
/* ------------------------------------------------------------------ */

// [注入点] mie → getSurfaceCaps（bundle 5350-5352）。
// TODO(接线): 接回会话上下文的 surfaceCapabilities.caps()；默认按本地会话面处理。
function getSurfaceCaps(): SurfaceCaps {
  return DEFAULT_SURFACE_CAPS;
}

// [注入还原] hie → isRemoteWorkspace（bundle 5353-5355，经注入的 getSurfaceCaps）。
function isRemoteWorkspace(): boolean {
  return getSurfaceCaps().workspace === "remote";
}

// [注入点] die → getProjectCwd（bundle 5335-5337：会话项目 cwd）。
// TODO(接线): 接回会话上下文；占位回退当前进程 cwd。
function getProjectCwd(): string {
  return process.cwd();
}

// [注入点] Ah → getOriginalCwdOrNull（bundle 5331-5333：无 originalCwd 上下文时 null）。
// TODO(接线): 接回会话上下文；占位恒 null（视为无 originalCwd 记录）。
function getOriginalCwdOrNull(): string | null {
  return null;
}

// [注入点] xh → getOriginalCwd（bundle 5328-5330：会话 originalCwd）。
// TODO(接线): 接回会话上下文；占位回退当前进程 cwd。
function getOriginalCwd(): string {
  return process.cwd();
}

/* ------------------------------------------------------------------ */
/* 错误 message 重写（bundle 22678-22722）                             */
/* ------------------------------------------------------------------ */

/** wFt → getStackWithoutHeader：剥掉 stack 首行（"Name: message"），仅返回帧部分。 */
function getStackWithoutHeader(error: Error): string {
  const stack = typeof error.stack === "string" ? error.stack : "";
  const message = typeof error.message === "string" ? error.message : "";
  const headerLength = findStackHeaderLength(stack, error.name, message);
  return headerLength === -1 ? stack : stack.slice(headerLength + 1);
}

/** CFt → findStackHeaderLength：计算 stack 首行长度（name: message 变体逐一匹配），找不到 → -1。 */
function findStackHeaderLength(stack: string, name: unknown, message: string): number {
  const startsWithLine = (prefix: string) => prefix !== "" && stack.startsWith(`${prefix}\n`);
  if (message !== "") {
    const named = typeof name === "string" && name !== "" ? `${name}: ${message}` : "";
    if (named !== "" && startsWithLine(named)) return named.length;
    const colonPrefix = `: ${message}`;
    const index = stack.indexOf(`${colonPrefix}\n`);
    return index > 0 && !stack.slice(0, index).includes("\n")
      ? index + colonPrefix.length
      : name === "" && startsWithLine(message)
        ? message.length
        : -1;
  }
  const fallbackName =
    name === undefined
      ? "Error"
      : typeof name === "string"
        ? name
        : typeof name === "number" || typeof name === "boolean" || typeof name === "bigint" || name === null
          ? String(name)
          : "";
  return startsWithLine(fallbackName) ? fallbackName.length : -1;
}

/** Pbe → rewriteErrorMessage：原对象上重写 message，stack 换成 "Name: 新 message" + 原 stack 帧；
 *  任一步异常静默忽略。 */
export function rewriteErrorMessage(error: Error, message: string): Error {
  try {
    const stack = typeof error.stack === "string" ? error.stack : "";
    const framesPortion = getStackWithoutHeader(error);
    const rawFrames =
      framesPortion.length < stack.length && stack.endsWith(framesPortion)
        ? framesPortion.replace(/\n$/, "").split("\n")
        : [];
    const frames = rawFrames.every((frame) => frame.trimStart().startsWith("at ")) ? rawFrames : [];
    error.stack = [`${error.name}: ${message}`, ...frames].join("\n");
    error.message = message;
  } catch {}
  return error;
}

/* ------------------------------------------------------------------ */
/* 远程/桌面会话检测（bundle 22724-22733）                             */
/* ------------------------------------------------------------------ */

/** Dbe → noopDesktopSessionInit：桌面会话检测的空占位依赖（bundle 22724 原样为空函数）。 */
function noopDesktopSessionInit(): void {}
void noopDesktopSessionInit;

/** xFt → getRemoteSessionInfo：表面能力里的 remote 信息（无远程会话为 null）。 */
export function getRemoteSessionInfo(): unknown {
  return getSurfaceCaps().remote;
}

/** fb → isRemoteOrDesktopSession：workspace 为 remote 或存在 remote 会话信息。 */
export function isRemoteOrDesktopSession(): boolean {
  return isRemoteWorkspace() || getRemoteSessionInfo() !== null;
}

/* ------------------------------------------------------------------ */
/* AsyncLocalStorage cwd 上下文（bundle 22735-22774）                  */
/* ------------------------------------------------------------------ */

/** 异步调用帧（Md 上下文的 .call 形状）。 */
interface WorkUnitCallFrame {
  isOver: boolean;
  outer: WorkUnitContext | null | undefined;
}

/** Md 上下文形状：当前工作单元（含 cwd 与嵌套 call 链）。 */
export interface WorkUnitContext {
  cwd?: string;
  call?: WorkUnitCallFrame | undefined;
  [key: string]: unknown;
}

/** TFt → workUnitStorage：AsyncLocalStorage 上下文（Md 模块 init 创建）。 */
export const workUnitStorage = new AsyncLocalStorage<WorkUnitContext>();

/** Nbe → hasAsyncCallContext：存在任一 call 链根（RFt）。 */
function hasAsyncCallContext(): boolean {
  return findRootCallContext() !== undefined;
}

/** kFt → resolveWorkUnitCwd：优先异步上下文 cwd，缺省回退会话项目 cwd（die）。 */
function resolveWorkUnitCwd(): string {
  return getWorkUnitContext()?.cwd ?? getProjectCwd();
}

/** XC → getCwdOrNull：无异步 cwd 且无 originalCwd 上下文 → null；否则 cg()。 */
export function getCwdOrNull(): string | null {
  if (getWorkUnitContext()?.cwd === undefined && getOriginalCwdOrNull() === null) return null;
  return getCwdWithFallback();
}

/** cg → getCwdWithFallback：取工作单元 cwd；NoWorkingDirError 且无 originalCwd 上下文时原样上抛，
 *  其余错误回退 originalCwd（xh）。 */
export function getCwdWithFallback(): string {
  try {
    return resolveWorkUnitCwd();
  } catch (error) {
    if (isNoWorkingDirError(error) && getOriginalCwdOrNull() === null) throw error;
    return getOriginalCwd();
  }
}

/** qP → getCwdUnlessRemote：非远程/桌面会话 → cg()；远程/桌面会话 → undefined。 */
export function getCwdUnlessRemote(): string | undefined {
  return !hasAsyncCallContext() && isRemoteOrDesktopSession() ? undefined : getCwdWithFallback();
}

/** Mbe → walkActiveCallFrame：沿 call.outer 上溯，跳过已结束（isOver）的帧（outer 允许 null）。 */
function walkActiveCallFrame(context: WorkUnitContext | null | undefined): WorkUnitContext | null | undefined {
  let current = context;
  while (current?.call?.isOver === true) current = current.call.outer;
  return current;
}

/** VK → getWorkUnitContext：当前异步上下文（跳过已结束帧）。 */
export function getWorkUnitContext(): WorkUnitContext | null | undefined {
  return walkActiveCallFrame(workUnitStorage.getStore());
}

/** RFt → findRootCallContext：上溯到 call 链最外层根。 */
function findRootCallContext(): WorkUnitContext | null | undefined {
  let context: WorkUnitContext | null | undefined = getWorkUnitContext();
  while (context?.call !== undefined) context = walkActiveCallFrame(context.call.outer);
  return context;
}

/* ------------------------------------------------------------------ */
/* macOS 缺 Xcode 的 git 检测（bundle 22775-22796）                    */
/* ------------------------------------------------------------------ */

/** YK → MAC_GIT_MISSING_XCODE_MESSAGE（bundle 22792）。 */
export const MAC_GIT_MISSING_XCODE_MESSAGE =
  "git is not installed on this Mac. To install it, run xcode-select --install, then try again.";

/** YP → isMacGitMissingXcodeTools：darwin 且未设 DEVELOPER_DIR，命令解析到 /usr/bin/git，
 *  且无 CommandLineTools / xcode_select_link / Xcode.app → true（由调用方提示 YK 文案）。 */
export function isMacGitMissingXcodeTools(command: string, env: Record<string, string | undefined>): boolean {
  if (process.platform !== "darwin" || Boolean(env.DEVELOPER_DIR)) return false;
  try {
    return (
      (command.includes("/")
        ? command
        : (env.PATH ?? "")
            .split(":")
            .filter((entry) => path.isAbsolute(entry))
            .map((entry) => path.join(entry, command))
            .find((candidate) => fs.existsSync(candidate))) === "/usr/bin/git" &&
      fs.statSync("/Library/Developer/CommandLineTools", { throwIfNoEntry: false }) === undefined &&
      fs.lstatSync("/var/db/xcode_select_link", { throwIfNoEntry: false }) === undefined &&
      !fs.readdirSync("/Applications").some((entry) => /^Xcode.*\.app$/i.test(entry))
    );
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* git 仓库根类（bundle 22798-22823）                                  */
/* ------------------------------------------------------------------ */

/** JC → RepositoryRoot：仓库根/起始目录句柄（path 不可变；测试入口要求绝对路径）。 */
export class RepositoryRoot {
  readonly #path: string;

  constructor(folderPath: string) {
    this.#path = folderPath;
  }

  get path(): string {
    return this.#path;
  }

  /** 进程可执行文件所在盘根（Windows）/ 文件系统根。 */
  static filesystemRoot(): RepositoryRoot {
    return new RepositoryRoot(path.parse(process.execPath).root || path.sep);
  }

  static forTests(folder: string): RepositoryRoot {
    if (!path.isAbsolute(folder)) throw Error("a test start folder must be absolute");
    return new RepositoryRoot(folder);
  }
}

/** Ube → buildGitSpawnOptions：剔除 OLD?PWD（大小写不敏感）后的 git spawn 参数包。 */
export function buildGitSpawnOptions(
  root: RepositoryRoot,
  gitDir: string,
  args: string[],
  env: Record<string, string>,
): { cwd: string; args: string[]; env: Record<string, string> } {
  const filteredEnv = { ...env };
  for (const key of Object.keys(env)) if (/^(?:OLD)?PWD$/i.test(key)) delete filteredEnv[key];
  return { cwd: root.path, args: ["-C", gitDir, ...args], env: filteredEnv };
}

/** Fbe → FOUND_REPOSITORY_GIT_ENV：git 找到仓库时的标记 env 名（bundle 22819）。 */
export const FOUND_REPOSITORY_GIT_ENV = "CLAUDE_CODE_FOUND_REPOSITORY_GIT";
