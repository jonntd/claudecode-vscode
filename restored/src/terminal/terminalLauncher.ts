/**
 * terminalLauncher.ts —— Claude CLI 终端启动器 + Windows shell 判定。
 *
 * 来源：bundle.pretty.js 141164-141401（yd/k_r/mtt/dre/R_r/O_r/P_r/htt/gtt/I_r/D_r/_tt/ytt/
 *       btt/Stt/Ett/L_r/N_r/M_r），并内联还原 M_r 依赖的 env 判定小函数
 *       （Jte@132276/Qte@132277/Kd@50476/OXe@132283/PXe@132286/h0@132292/Q$@135479/ff@16281）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   yd  → focusActiveTerminal          M_r  → launchClaudeTerminal
 *   wtt → （注册在 commands.ts：registerTerminalCommands，调用本文件 launchClaudeTerminal）
 *   mtt → readWindowsTerminalProfileInfo   dre → normalizeWindowsExecutableName
 *   R_r → hasWindowsPathSpecialChars       gtt → classifyShellExecutableName
 *   I_r → classifyShellExecutablePath      D_r → classifyShellExecutablePaths
 *   _tt → detectWindowsShellKind           btt → buildClaudeLaunchCommand
 *   Stt → isClaudeLaunchCommandExit        Ett → buildFullLaunchCommandLine
 *   L_r → readWindowsTerminalConfig        N_r → isValidTerminalLocation
 *   ff  → escapeShellArgs                  Q$  → telemetryTerminalEnv
 *   Jte → isClaudeConfigDirName            Qte → pickClaudeConfigDirEntry
 *   Kd  → resolveIfAbsolute                OXe → shouldInjectConfigDir
 *   PXe → pickConfigDirOverride            h0  → normalizeEnvEntries
 *   k_r/O_r/P_r/htt → POWERSHELL_PROFILE_SOURCES / POWERSHELL_NAMES / POSIX_NAMES / EXECUTABLE_SUFFIX
 *   ytt → POWERSHELL_CLI_NOT_ON_PATH_MESSAGE
 *
 * 注入点（接线 TODO）：
 *   - getSetting：原 Bt（claudeCode.* 设置读取），由 extension.ts 装配层注入。
 *   - resolveClaudeExecutable：原 Dd@16105（spawn/env 模块负责，内部 wmt()/v_e 未在本次还原范围）。
 */

import * as path from "path";
import * as vscode from "vscode";

/** claudeCode.* 设置读取函数（原始符号: Bt@56734 —— workspace.getConfiguration("claudeCode").get(key)） */
export type GetSetting = <T = unknown>(key: string) => T | undefined;

/** 终端启动所需的外部依赖（全部通过注入接入，见文件头注入点说明） */
export interface ClaudeTerminalDeps {
  /** 原始符号: Bt */
  getSetting: GetSetting;
  /**
   * 原始符号: Dd@16105 —— 解析 claude 可执行文件。
   * 非 win32 或带路径分隔符时原样返回；否则按 PATH 探测真实绝对路径。
   */
  resolveClaudeExecutable(name: string, preferRealPath: boolean): string;
}

/** shell 种类判定结果（原始 gtt/I_r/D_r/_tt 的返回值） */
export type ClaudeShellKind = "powershell" | "cmd" | "bash" | "unknown";

/** terminal.open 命令允许的 location 实参（原始 N_r） */
export type TerminalLocationKind = "bottom" | "window" | "beside";

/** terminal.integrated.profiles.windows 解析结果（原始 mtt 返回值） */
interface WindowsTerminalProfileInfo {
  suppressBuiltinName?: boolean;
  profileSource?: string;
  profilePath?: unknown;
}

/** readWindowsTerminalConfig 的返回值（原始 L_r 返回值） */
interface WindowsTerminalConfig {
  profileName: string | undefined;
  profileSource: string | undefined;
  profilePath: unknown;
  suppressBuiltinName: boolean | undefined;
  envShell: string | undefined;
}

/** 声明为内置 profile 的 source 名（原始 k_r@141171） */
const POWERSHELL_PROFILE_SOURCES = new Set(["PowerShell", "Git Bash"]);

/** PowerShell 家族可执行名（原始 O_r@141195） */
const POWERSHELL_NAMES = new Set(["powershell", "pwsh"]);

/** POSIX shell 家族可执行名（原始 P_r@141196） */
const POSIX_NAMES = new Set(["bash", "sh", "zsh", "wsl"]);

/** 可执行文件后缀（原始 htt@141197） */
const EXECUTABLE_SUFFIX = /\.(exe|com|bat|cmd)$/;

/**
 * PowerShell 下 PATH 找不到 claude CLI 时的报错文案（原始 ytt@141266）。
 * 可观察字符串，与原 bundle 完全一致。
 */
const POWERSHELL_CLI_NOT_ON_PATH_MESSAGE =
  "Could not locate the Claude CLI on PATH. Launching by name in a PowerShell terminal would run a 'claude' from the open folder instead of the installed CLI, so the launch was blocked. Make sure the Claude CLI's install directory is on your system PATH (not only your PowerShell profile), then restart VS Code and try again. VS Code reads PATH when it starts, so PATH changes take effect only after a restart.";

/**
 * 聚焦当前活动终端（原始符号: yd@141164）。
 * 被 legacy diff accept/reject 命令与 MCP close_tab 在操作后调用。
 */
export function focusActiveTerminal(): void {
  try {
    const activeTerminal = vscode.window.activeTerminal;
    if (activeTerminal) activeTerminal.show();
  } catch (error) {
    console.error("Error focusing terminal:", error);
  }
}

/**
 * 读取 terminal.integrated.profiles.windows 中默认 profile 的来源信息
 * （原始符号: mtt@141173）。suppressBuiltinName 恒为 true 是原逻辑（只要默认 profile 命中）。
 */
function readWindowsTerminalProfileInfo(
  profilesWindows: unknown,
  defaultProfileName: string | undefined,
): WindowsTerminalProfileInfo {
  if (!defaultProfileName || typeof profilesWindows !== "object" || profilesWindows === null) return {};
  if (!Object.hasOwn(profilesWindows, defaultProfileName)) return {};
  const profile = (profilesWindows as Record<string, unknown>)[defaultProfileName];
  if (typeof profile === "object" && profile !== null) {
    const profileRecord = profile as Record<string, unknown>;
    if (profileRecord.source !== undefined) {
      return POWERSHELL_PROFILE_SOURCES.has(profileRecord.source as string)
        ? { suppressBuiltinName: true, profileSource: profileRecord.source as string }
        : { suppressBuiltinName: true };
    }
    if (profileRecord.path !== undefined) return { suppressBuiltinName: true, profilePath: profileRecord.path };
  }
  return { suppressBuiltinName: true };
}

/** 取可执行文件路径的末段文件名并归一化（原始符号: dre@141182） */
function normalizeWindowsExecutableName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .toLowerCase()
    .replace(/.*[\\/]/, "")
    .replace(/^[a-z]:/, "")
    .replace(/[. ]+$/, "");
}

/** 判定 Windows 路径是否含特殊字符/控制字符/盘符外冒号（原始符号: R_r@141187） */
function hasWindowsPathSpecialChars(value: string): boolean {
  if (/[<>"|?*]/.test(value)) return true;
  for (let index = 0; index < value.length; index++) if (value.charCodeAt(index) < 32) return true;
  return value
    .replace(/^[A-Za-z]:/, "")
    .replace(/\$\{[^}]*\}/g, "")
    .includes(":");
}

/** 按可执行名（去后缀）判定 shell 种类（原始符号: gtt@141199） */
function classifyShellExecutableName(name: string): ClaudeShellKind {
  const bare = name.replace(EXECUTABLE_SUFFIX, "");
  if (bare === "") return "unknown";
  if (POWERSHELL_NAMES.has(bare)) return "powershell";
  if (bare === "cmd") return "cmd";
  if (POSIX_NAMES.has(bare)) return "bash";
  return "unknown";
}

/** 按单个可执行路径判定 shell 种类（原始符号: I_r@141208） */
function classifyShellExecutablePath(executablePath: unknown): ClaudeShellKind {
  const normalized = normalizeWindowsExecutableName(executablePath);
  if (normalized.includes("${")) return "powershell";
  if (/~\d+$/.test(normalized.replace(EXECUTABLE_SUFFIX, ""))) return "powershell";
  return classifyShellExecutableName(normalized);
}

/** 多个候选路径判定不一致时按 powershell > cmd > unknown 仲裁（原始符号: D_r@141217） */
function classifyShellExecutablePaths(executablePaths: unknown[]): ClaudeShellKind {
  const kinds = executablePaths.map(classifyShellExecutablePath);
  const first = kinds[0] ?? "unknown";
  if (kinds.every((kind) => kind === first)) return first;
  if (kinds.includes("powershell")) return "powershell";
  if (kinds.includes("cmd")) return "cmd";
  return "unknown";
}

/**
 * 综合 profileSource/profilePath/profileName/envShell 判定 Windows shell 种类
 * （原始符号: _tt@141225）。
 */
function detectWindowsShellKind(config: WindowsTerminalConfig): ClaudeShellKind {
  if (config.profileSource === "PowerShell") return "powershell";
  if (config.profileSource === "Git Bash") return "bash";
  const profilePath = config.profilePath;
  const candidatePaths = (Array.isArray(profilePath) ? profilePath : [profilePath])
    .map((candidate) => {
      if (typeof candidate === "object" && candidate !== null) {
        const candidateRecord = candidate as Record<string, unknown>;
        const innerPath = candidateRecord.path;
        if (typeof innerPath === "string") return innerPath;
      }
      return candidate;
    })
    .filter(
      (candidate) =>
        typeof candidate === "string" &&
        normalizeWindowsExecutableName(candidate) !== "" &&
        !hasWindowsPathSpecialChars((candidate as string).replace(/^\\\\\?\\/, "")),
    );
  const pathKind = classifyShellExecutablePaths(candidatePaths);
  if (pathKind !== "unknown") return pathKind;
  const builtinName = !config.suppressBuiltinName && typeof config.profileName === "string" ? config.profileName : "";
  if (builtinName === "PowerShell" || builtinName === "Windows PowerShell") return "powershell";
  if (builtinName === "Command Prompt") return "cmd";
  if (builtinName === "Git Bash" || builtinName.endsWith(" (WSL)")) return "bash";
  if (candidatePaths.length === 0) {
    const envShellKind = normalizeWindowsExecutableName(config.envShell);
    if (envShellKind === "") return "powershell";
    return classifyShellExecutableName(envShellKind);
  }
  return "unknown";
}

/**
 * 组装终端里启动 claude 的命令行（原始符号: btt@141273）。
 * 仅 win32 且 PowerShell 且 CLI 解析失败（executable 为空）时返回 null 阻止启动。
 */
function buildClaudeLaunchCommand(
  platform: string,
  executable: string | undefined,
  shellKind: ClaudeShellKind,
): string | null {
  if (platform !== "win32") return "claude";
  if (!executable) return shellKind === "powershell" ? null : "claude";
  if (shellKind === "powershell") return `& '${executable.replaceAll(/['\u2018-\u201B]/g, (quote) => quote + quote)}'`;
  if (shellKind === "cmd") {
    if (/[%!"\r\n]/.test(executable)) return "claude";
    return `"${executable}"`;
  }
  return "claude";
}

/**
 * 终端退出时判定是否为“启动命令自身以 0 退出”（原始符号: Stt@141287），
 * 命中则释放终端。cmd 包装命令（带引号）不算。
 */
function isClaudeLaunchCommandExit(commandLineValue: string, launchCommandLine: string, exitCode: number | undefined): boolean {
  if (exitCode !== 0) return false;
  if (commandLineValue.startsWith("claude ")) return true;
  if (commandLineValue !== launchCommandLine) return false;
  return !launchCommandLine.startsWith('"');
}

/** POSIX shell 参数转义（原始符号: ff@16281，Ett 拼接启动行时使用） */
function escapeShellArgs(args: readonly unknown[], shellKind: ClaudeShellKind = "bash"): string {
  return args
    .map((arg) => {
      const text = String(arg);
      if (shellKind === "powershell") {
        if (text === "") return "''";
        if (/^[A-Za-z0-9_./:=@+,-]+$/.test(text)) return text;
        return "'" + text.replaceAll(/['\u2018-\u201B]/g, (q) => q + q) + "'";
      }
      if (shellKind === "cmd") {
        if (text === "") return '""';
        if (/^[A-Za-z0-9_./:=@+,-]+$/.test(text)) return text;
        const safe = text.replaceAll(/[%!^\r\n]/g, "").replaceAll('"', '\\"');
        return `"${safe}"`;
      }
      if (text === "") return "''";
      if (/^[A-Za-z0-9_./:=@+,-]+$/.test(text)) return text;
      return "'" + text.replaceAll("'", `'"'"'`) + "'";
    })
    .join(" ");
}

/** 启动命令 + args + prompt 拼成完整命令行（原始符号: Ett@141292） */
function buildFullLaunchCommandLine(
  command: string,
  args: readonly unknown[],
  promptArgument?: string,
  shellKind: ClaudeShellKind = "bash",
): string {
  const fullArgs = [...args];
  if (promptArgument) fullArgs.push(promptArgument);
  return fullArgs.length > 0 ? `${command} ${escapeShellArgs(fullArgs, shellKind)}` : command;
}

/** 读取 terminal.integrated 默认 Windows profile 与 env.shell（原始符号: L_r@141297） */
function readWindowsTerminalConfig(): WindowsTerminalConfig {
  const terminalConfig = vscode.workspace.getConfiguration("terminal.integrated");
  const defaultProfileName = terminalConfig.get<string | undefined>("defaultProfile.windows") ?? undefined;
  const { profileSource, profilePath, suppressBuiltinName } = readWindowsTerminalProfileInfo(
    terminalConfig.get("profiles.windows"),
    typeof defaultProfileName === "string" ? defaultProfileName : undefined,
  );
  return {
    profileName: defaultProfileName,
    profileSource,
    profilePath,
    suppressBuiltinName,
    envShell: vscode.env.shell,
  };
}

/** 校验 terminal.open 的 location 实参（原始符号: N_r@141308） */
export function isValidTerminalLocation(location: unknown): location is TerminalLocationKind {
  return typeof location === "string" && ["bottom", "window", "beside"].includes(location);
}

/** CLAUDE_CONFIG_DIR 环境变量名判定（win32 大小写不敏感）（原始符号: Jte@132276） */
function isClaudeConfigDirName(name: string, platform: string = process.platform): boolean {
  return platform === "win32" ? name.toUpperCase() === "CLAUDE_CONFIG_DIR" : name === "CLAUDE_CONFIG_DIR";
}

/** 绝对路径校验并 resolve（原始符号: Kd@50476；win32 有额外盘符/UNC 校验） */
function resolveIfAbsolute(value: unknown): string | undefined {
  if (typeof value !== "string" || !path.isAbsolute(value)) return undefined;
  if (process.platform === "win32" && !/^([A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/]+[^\\/])/.test(value)) return undefined;
  return path.resolve(value);
}

/**
 * 从环境变量条目里取最后一个值为绝对路径的 CLAUDE_CONFIG_DIR
 * （原始符号: Qte@132277；winAbs 分支本文件用不到，保持原签名语义只实现 t=false 路径）。
 */
function pickClaudeConfigDirEntry(entries: { name: string; value: string }[]): string | undefined {
  let found: string | undefined;
  for (const { name, value } of entries) {
    const absolute = resolveIfAbsolute(value) !== undefined;
    if (isClaudeConfigDirName(name) && absolute) found = value;
  }
  return found;
}

/**
 * 是否需要为本次终端启动注入 CLAUDE_CONFIG_DIR
 * （原始符号: OXe@132283 —— 带 --resume 参数或 prompt 以 / 开头时）。
 */
function shouldInjectConfigDir(promptArgument: string | undefined, args: unknown[] | undefined): boolean {
  return args?.includes("--resume") === true || promptArgument?.startsWith("/") === true;
}

/**
 * 归一化 environmentVariables 设置为数组形态（原始符号: h0@132292，
 * 支持数组项 {name,value} 与对象两种配置形态）。
 */
function normalizeEnvEntries(raw: unknown): { name: string; value: string }[] {
  if (Array.isArray(raw)) {
    return (raw as unknown[])
      .filter((entry) => entry != null && typeof entry === "object" && typeof (entry as Record<string, unknown>).name === "string")
      .map((entry) => {
        const record = entry as Record<string, unknown>;
        return { name: record.name as string, value: record.value == null ? "" : String(record.value) };
      });
  }
  if (raw != null && typeof raw === "object") {
    return Object.entries(raw as Record<string, unknown>).map(([name, value]) => ({
      name,
      value: value == null ? "" : String(value),
    }));
  }
  return [];
}

/**
 * 计算注入终端的 CLAUDE_CONFIG_DIR 覆盖值（原始符号: PXe@132286）。
 * 配置了进程包装器时永不注入；设置里的 config dir 与进程环境不一致时也不注入。
 */
function pickConfigDirOverride(
  envEntries: { name: string; value: string }[],
  configDirFromEnv: string | undefined,
  wrapperConfigured: boolean,
): string | undefined {
  if (wrapperConfigured) return undefined;
  const entry = pickClaudeConfigDirEntry(envEntries);
  if (entry !== undefined && configDirEnvHasValue(configDirFromEnv) && resolveIfAbsolute(configDirFromEnv) !== resolveIfAbsolute(entry)) {
    return undefined;
  }
  return entry;
}

/** configDirFromEnv 非空判断（原内联 `t &&` 条件） */
function configDirEnvHasValue(value: string | undefined): value is string {
  return Boolean(value);
}

/** 遥测关闭时给终端补 DISABLE_TELEMETRY=1（原始符号: Q$@135479） */
function telemetryTerminalEnv(): Record<string, string> {
  return vscode.env.isTelemetryEnabled ? {} : { DISABLE_TELEMETRY: "1" };
}

/**
 * 新建一个运行 Claude CLI 的瞬态终端（原始符号: M_r@141310）。
 *
 * 行为要点（全部忠实于原 bundle）：
 *  - showLaunchProgress（默认 true）时先弹 2 秒 "Claude Code launching..." 进度通知；
 *  - location 映射：beside/缺省 → Beside 分栏，window → ViewColumn.One，bottom → 缺省面板；
 *  - win32 下按 Windows shell 判定选择启动形态，PowerShell 且 PATH 上找不到 CLI 时抛错阻止；
 *  - 终端 env 恒带 NoDefaultCurrentDirectoryInExePath=1，命中 --resume/绝对路径 prompt 时
 *    视设置注入 CLAUDE_CONFIG_DIR，遥测关闭时补 DISABLE_TELEMETRY=1；
 *  - shell integration 就绪后用它执行启动行；3 秒兜底 sendText；
 *  - 启动命令自身以 0 退出时释放终端；location=window 时把编辑器移到新窗口。
 */
export async function launchClaudeTerminal(
  output: vscode.LogOutputChannel,
  context: vscode.ExtensionContext,
  showLaunchProgress = true,
  promptArgument: string | undefined,
  args: unknown[] = [],
  location: TerminalLocationKind | undefined,
  deps: ClaudeTerminalDeps,
): Promise<{ terminal: vscode.Terminal; claudeRunning: boolean }> {
  output.info("Creating new Claude terminal");
  if (showLaunchProgress) {
    vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "Claude Code launching...", cancellable: false },
      async () => new Promise<void>((resolve) => setTimeout(resolve, 2000)),
    );
  }
  const editorLocation =
    location === "beside" || location === undefined
      ? { viewColumn: vscode.ViewColumn.Beside }
      : location === "window"
        ? { viewColumn: vscode.ViewColumn.One }
        : undefined;
  const shellKind: ClaudeShellKind = process.platform === "win32" ? detectWindowsShellKind(readWindowsTerminalConfig()) : "bash";
  const launchCommand = buildClaudeLaunchCommand(
    process.platform,
    deps.resolveClaudeExecutable("claude", true),
    shellKind,
  );
  if (launchCommand === null) throw Error(POWERSHELL_CLI_NOT_ON_PATH_MESSAGE);
  const launchCommandLine = buildFullLaunchCommandLine(launchCommand, args, promptArgument, shellKind);
  const configDirOverride = shouldInjectConfigDir(promptArgument, args)
    ? pickConfigDirOverride(
        normalizeEnvEntries(deps.getSetting("environmentVariables")),
        process.env.CLAUDE_CONFIG_DIR,
        Boolean(deps.getSetting("claudeProcessWrapper")),
      )
    : undefined;
  const terminal = vscode.window.createTerminal({
    name: process.env.CLAUDE_CODE_TERMINAL_TITLE || "Gode Code",
    iconPath: vscode.Uri.file(path.join(context.extensionPath, "resources", "gode-code-logo.svg")),
    location: editorLocation,
    isTransient: true,
    env: {
      NoDefaultCurrentDirectoryInExePath: "1",
      ...(configDirOverride === undefined ? {} : { CLAUDE_CONFIG_DIR: configDirOverride }),
      ...telemetryTerminalEnv(),
    },
  });
  const endSub = vscode.window.onDidEndTerminalShellExecution((event) => {
    if (
      event.terminal === terminal &&
      isClaudeLaunchCommandExit(event.execution.commandLine.value, launchCommandLine, event.exitCode)
    ) {
      output.info(
        `Claude terminal closed after ${event.execution.commandLine.value === launchCommandLine ? "its launch command" : "another claude command"} exited with code 0`,
      );
      terminal.dispose();
    }
  });
  let shellIntegrationSeen = false;
  const siSub = vscode.window.onDidChangeTerminalShellIntegration(async (event) => {
    if (event.terminal === terminal && !shellIntegrationSeen) {
      shellIntegrationSeen = true;
      output.info("Terminal shell integration available");
      event.shellIntegration.executeCommand(launchCommandLine);
    }
  });
  const closeSub = vscode.window.onDidCloseTerminal((closed) => {
    if (closed === terminal) {
      endSub.dispose();
      siSub.dispose();
      closeSub.dispose();
    }
  });
  context.subscriptions.push(endSub, siSub, closeSub);
  setTimeout(() => {
    if (!terminal.shellIntegration && !shellIntegrationSeen) {
      shellIntegrationSeen = true;
      terminal.sendText(launchCommandLine);
    }
  }, 3000);
  terminal.show();
  if (location === "window") await vscode.commands.executeCommand("workbench.action.moveEditorToNewWindow");
  return { terminal, claudeRunning: true };
}
