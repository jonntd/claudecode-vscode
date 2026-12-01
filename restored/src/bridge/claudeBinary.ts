/**
 * 内置 Claude CLI 二进制解析。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 137959-137967  vB  → resolveClaudeBinaryAssets（核心：包装器/回退/报错分流）
 *   - 137968-137980  Ugr → findBundledBinaryPath（resources/native-binaries/<plat>-<arch|musl>/claude[.exe]
 *                        → win32-arm64 回退 win32-x64 → resources/native-binary 回退）
 *   - 137981-137987  Fgr → detectBundledBinarySystem（读文件魔数判断打包的是哪个系统的产物）
 *   - 137988         $gr → taggedError
 *   - 109529-109548  iU  → readBinaryHeaderSystem（MZ/ELF/Mach-O 魔数）
 *   - 109549-109561  nk  → hostSystemName
 *   - 109562-109586  VZ  → isMuslLinux（带缓存；/lib/libc.musl-* 探测 + ldd 输出）
 *   - 109587-109592  YZ  → describePlatformBuild
 *   - 109593-109600  ZZ/MWe → describeUnsupportedPlatform（错误文案，原文保留）
 *   - 109474-109484  ws  → buildCliCommand（可执行文件 + 参数 → spawn 命令）
 */

import * as fs from "fs";
import * as path from "path";
import { spawnSync } from "child_process";
import { readClaudeCodeSetting } from "../env/subprocessEnv";

/** asAbsolutePath 所需的最小上下文面（真实实现为 vscode.ExtensionContext）。 */
export interface BinaryResolutionContextLike {
  asAbsolutePath(relativePath: string): string;
}

/** getClaudeBinary 的返回（mn.spawnClaude 与 Chrome MCP 命令装配共用）。 */
export interface ClaudeBinaryResolution {
  pathToClaudeCodeExecutable: string;
  executableArgs: string[];
  env: NodeJS.ProcessEnv;
  /** 是否经 claudeProcessWrapper 设置的包装进程启动 */
  viaProcessWrapper: boolean;
  /** vB 不产生该字段；buildCliCommand 消费（原始符号 ws 解构的 nodePath） */
  nodePath?: string | undefined;
}

/** 带分类的错误（原始符号: $gr @137988） */
export function taggedError(message: string, errorClass: string): Error & { errorClass: string } {
  return Object.assign(Error(message), { errorClass }) as Error & { errorClass: string };
}

/** 主机系统名（原始符号: nk @109549） */
export type HostSystemName = "Linux" | "macOS" | "Windows";

export function hostSystemName(): HostSystemName | undefined {
  switch (process.platform) {
    case "linux":
      return "Linux";
    case "darwin":
      return "macOS";
    case "win32":
      return "Windows";
    default:
      return undefined;
  }
}

const MACHO_MAGICS = new Set([4277009102, 4277009103, 3472551422, 3489328638, 3405691582]);

/**
 * 读二进制前 4 字节判系统（原始符号: iU @109529）。
 * "MZ"→Windows；ELF 魔数→Linux；Mach-O 魔数集合→macOS；其余/读取失败→undefined。
 */
export function readBinaryHeaderSystem(filePath: string): HostSystemName | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(4);
    const read = fs.readSync(fd, buf, 0, buf.length, 0);
    if (read >= 2 && buf[0] === 77 && buf[1] === 90) return "Windows";
    if (read < 4) return undefined;
    const magic = buf.readUInt32BE(0);
    if (magic === 2135247942) return "Linux"; // 0x7f454c46 ELF
    if (MACHO_MAGICS.has(magic)) return "macOS";
    return undefined;
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // [还原省略] 关闭失败的静默处理与原实现一致
      }
    }
  }
}

let muslCache: boolean | undefined;

/** Linux musl 检测（原始符号: VZ @109562；结果缓存到模块级 tk）。 */
export function isMuslLinux(): boolean {
  if (muslCache !== undefined) return muslCache;
  if (process.platform !== "linux") return false;
  try {
    if (fs.existsSync("/lib/libc.musl-x86_64.so.1") || fs.existsSync("/lib/libc.musl-aarch64.so.1")) {
      muslCache = true;
      return true;
    }
    // 原实现为 execa("ldd /bin/ls ...", {reject:!1})；等价 spawnSync 还原
    const result = spawnSync("ldd", ["/bin/ls"], {
      env: process.env,
      timeout: 20000,
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
      shell: true,
    });
    if (result.status !== 0) return false;
    muslCache = (result.stdout ?? "").includes("musl");
    return muslCache;
  } catch {
    return false;
  }
}

/** 平台构建描述（原始符号: YZ @109587）：`系统 (plat-arch|alpine-arch)`。 */
export function describePlatformBuild(musl: boolean = isMuslLinux()): string {
  const tag = process.platform === "linux" && musl ? `alpine-${process.arch}` : `${process.platform}-${process.arch}`;
  const system = hostSystemName();
  return system === undefined ? tag : `${system} (${tag})`;
}

const OTHER_MARKETPLACE_NOTICE =
  "If you install from your organization's own marketplace, it may be serving the package for another platform.";

/** 找不到平台二进制的错误文案（原始符号: ZZ @109593+，可观察字符串原样保留）。 */
export function describeUnsupportedPlatform(bundledSystem: HostSystemName | undefined): string {
  const platform = describePlatformBuild();
  const base = `The Claude Code program for this computer, the ${platform} build, could not be found.`;
  if (bundledSystem === undefined) return base;
  return `${base} The installed extension holds the ${bundledSystem} build instead. ${OTHER_MARKETPLACE_NOTICE} Install the Claude Code extension made for ${platform}.`;
}

/**
 * 在扩展 resources 中定位内置 claude 二进制（原始符号: Ugr @137968）。
 * 优先 resources/native-binaries/<platform>-<arch|arch-musl>/claude[.exe]；
 * win32-arm64 回退 win32-x64；再回退旧目录 resources/native-binary/。
 */
export function findBundledBinaryPath(context: BinaryResolutionContextLike): string | undefined {
  const binary = process.platform === "win32" ? "claude.exe" : "claude";
  const archDir = isMuslLinux() ? `${process.arch}-musl` : process.arch;
  const primary = context.asAbsolutePath(
    path.join("resources", "native-binaries", `${process.platform}-${archDir}`, binary),
  );
  if (fs.existsSync(primary)) return primary;
  if (process.platform === "win32" && process.arch === "arm64") {
    const x64 = context.asAbsolutePath(path.join("resources", "native-binaries", "win32-x64", binary));
    if (fs.existsSync(x64)) return x64;
  }
  const legacy = context.asAbsolutePath(path.join("resources", "native-binary", binary));
  if (fs.existsSync(legacy)) return legacy;

  // 兜底回退：若 VSIX 打包时排除了 300MB 二进制，从本机用户目录与系统 PATH 寻找可用 claude
  const home = process.env.HOME || process.env.USERPROFILE || "";
  const candidates = [
    path.join(home, ".claude", "bin", binary),
    path.join(home, ".local", "bin", binary),
    "/usr/local/bin/" + binary,
    "/opt/homebrew/bin/" + binary,
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

/**
 * 判断扩展内置的裸二进制是哪个系统的产物（原始符号: Fgr @137981）。
 * 用于缺少当前平台产物时给出更准确的错误：读魔数并与本机系统比较，
 * 返回第一个「不是本机系统」的内置二进制所属系统；都是本机系统则 undefined。
 */
export function detectBundledBinarySystem(context: BinaryResolutionContextLike): HostSystemName | undefined {
  const host = hostSystemName();
  const candidates: string[] = [];
  const multiDir = context.asAbsolutePath(path.join("resources", "native-binaries"));
  try {
    for (const entry of fs.readdirSync(multiDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      for (const binary of ["claude", "claude.exe"]) {
        candidates.push(path.join(multiDir, entry.name, binary));
      }
    }
  } catch {
    // 目录不存在时忽略，继续回退检查旧目录
  }
  for (const binary of ["claude", "claude.exe"]) {
    candidates.push(context.asAbsolutePath(path.join("resources", "native-binary", binary)));
  }
  for (const filePath of candidates) {
    const system = readBinaryHeaderSystem(filePath);
    if (system !== undefined && system !== host) return system;
  }
  return undefined;
}

/**
 * 解析 CLI 启动资产（原始符号: vB @137959）。
 * - 配置了 claudeCode.claudeProcessWrapper → 用包装器启动，内置二进制作为其唯一参数；
 * - 否则必须找到内置二进制，找不到时抛 errorClass="unsupported_platform"
 *   并携带 bundledSystem 供错误文案二次还原（XZ）。
 * env 为宿主传入的子进程环境（通常来自 buildSubprocessEnv）。
 */
export function resolveClaudeBinaryAssets(
  context: BinaryResolutionContextLike,
  env: NodeJS.ProcessEnv,
): ClaudeBinaryResolution {
  const processWrapper = readClaudeCodeSetting<string>("claudeProcessWrapper");
  const bundled = findBundledBinaryPath(context);
  if (processWrapper) {
    return {
      pathToClaudeCodeExecutable: processWrapper,
      executableArgs: bundled ? [bundled] : [],
      env,
      viaProcessWrapper: true,
    };
  }
  if (!bundled) {
    const bundledSystem = detectBundledBinarySystem(context);
    throw Object.assign(taggedError(describeUnsupportedPlatform(bundledSystem), "unsupported_platform"), {
      bundledSystem,
    });
  }
  return { pathToClaudeCodeExecutable: bundled, executableArgs: [], env, viaProcessWrapper: false };
}

/**
 * 可执行文件 + 参数 → spawn 命令（原始符号: ws @109474）。
 * 有 executableArgs 时二进制自身即命令（wrapper 场景）；
 * 有 nodePath 时用 node 跑二进制；否则二进制可直接执行。
 */
export function buildCliCommand(
  resolution: Pick<ClaudeBinaryResolution, "pathToClaudeCodeExecutable" | "executableArgs" | "nodePath">,
  args: string[] = [],
): { command: string; args: string[] } {
  const { pathToClaudeCodeExecutable, executableArgs, nodePath } = resolution;
  if (executableArgs.length > 0) return { command: pathToClaudeCodeExecutable, args: [...executableArgs, ...args] };
  if (nodePath) return { command: nodePath, args: [pathToClaudeCodeExecutable, ...args] };
  return { command: pathToClaudeCodeExecutable, args };
}
