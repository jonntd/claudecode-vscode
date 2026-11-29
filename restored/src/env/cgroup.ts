/**
 * Linux cgroup 工具内存限制（Kye）：v1/v2 布局探测、memory.max/limit_in_bytes 写入、
 * OOM 事件遥测、按工具类别的 cgroup 目录管理，以及 spawn 选项组装（kK/RP）。
 *
 * 来源：vendor/bundle.pretty.js 21230-21480
 *   - 21230-21241   Bye：/proc/self/cgroup 解析（v1 memory 控制器行 / v2 统一层级）。
 *   - 21242-21244   CK：/proc/<pid>/stat comm 之后第 19 列（区域外 110895 行消费）。
 *   - 21245-21255   Wye：cgroup 设置读取器注册表（AK 实例；测试/宿主可注入 reader）。
 *   - 21256-21264   Kye：工具 cgroup 状态（qye 按 host memo 单例）。
 *   - 21265-21308   AUt：确保 cgroup 目录就绪（平台/diskless/CLAUDE_CODE_TOOL_MEMORY_LIMIT 闸门）。
 *   - 21309-21318   TUt：按工具类别取 cgroup 目录（"shell" 永不排除）。
 *   - 21319-21342   kUt/RUt：目录存在性保障（消失则重建）。
 *   - 21343-21376   OUt/PUt/IUt/jye/RP：排除类别解析（CLAUDE_CODE_TOOL_MEMORY_CGROUP_EXCLUDE、
 *                   tengu_tool_cgroup_exclude_classes、CLAUDE_CODE_MCP_MEMORY_CGROUP）与 spawn 选项。
 *   - 21377-21407   DUt/LUt/Vye/NUt/MUt：memory.events / memory.oom_control 的 oom_kill 计数遥测。
 *   - 21408-21426   Yye：mkdir + 写 memory.max（v2）/ memory.limit_in_bytes（v1）。
 *   - 21427-21453   UUt/FUt/$Ut/BUt/HUt：布局解析与默认上限计算（host - max(2GiB, 15%)，1 GiB 起步）。
 *   - 21454-21477   TK 模块：常量与单例（Hye/Gye/xUt/xK/AK/qye）。
 *   - 21478-21480   kK：useToolMemoryCgroup/toolCgroupClass → spawn 选项。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Bye → parseProcCgroup            CK  → readProcStatFieldAfterComm
 *   Wye → CgroupReaderRegistry       AK  → cgroupReaderRegistry
 *   Kye → ToolCgroupState            qye → toolCgroupStateMemo（lt/PerObjectMemo）
 *   AUt → ensureToolCgroupDir        TUt → getToolCgroupDir
 *   kUt → ensureCgroupDirExists      RUt → pathExists
 *   OUt → excludedCgroupClasses      PUt → parseExcludedClasses
 *   IUt → isMcpCgroupOptedOut        jye → normalizeClassSet
 *   RP  → spawnCgroupOptions         kK  → toolCgroupSpawnOptions
 *   DUt → parseOomKillCount          LUt → memoryEventsPath
 *   Vye → readFileUtf8              NUt → readOomKillCount
 *   MUt → checkOomKills              Yye → writeCgroupLimit
 *   UUt → layoutFromProcCgroup       FUt → resolveCgroupDir
 *   $Ut → defaultCapBytes            BUt → resolveLimitBytes
 *   HUt → parseSizeLimit             Hye → CGROUP_DIR_NAME
 *   Gye → CGROUP_1GIB_BYTES          xUt → CGROUP_MIN_CAP_BYTES
 *   xK  → CGROUP_CLASSES             TK  → tengu_tool_cgroup 遥测事件（模块 init）
 *   Ns  → toolCgroupState()（dH.host 键 → HOST_KEY 注入令牌）
 *
 * 注入点（跨批次符号，本地最小实现 + TODO(接线)）：
 *   we  → logDebug（bundle 8089，日志批次）
 *   ol  → logTelemetryEvent（bundle 16254，遥测批次）
 *   tg/nu → reportFeatureOk/reportFeatureBad（bundle 16270-16280，pf 模块；经注入的 ol 实现）
 *   ge/bd → getErrorCode/normalizeErrorCode（bundle 115-126，错误工具批次）
 *   Th  → isDisklessSession（bundle 5347；接 src/core/launchOptions.isDisklessBackendActive）
 *   _t  → getPlatformName（bundle 17215，宿主信息批次）
 *   Ns  → toolCgroupState（dH.host 宿主键 → HOST_KEY 占位令牌）
 *   lt  → PerObjectMemo（src/core/noWorkingDirError.ts 已还原，直接 import）
 *   Za  → isFalsyEnvValue（src/core/envBooleans.ts 已还原，直接 import）
 *   ln  → envProxy（src/env/envProxy.ts 本批次文件，直接 import）
 */

import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import { isFalsyEnvValue } from "../core/envBooleans";
import { PerObjectMemo } from "../core/noWorkingDirError";
import { isDisklessBackendActive } from "../core/launchOptions";
import { envProxy } from "./envProxy";

/* ------------------------------------------------------------------ */
/* 注入点（跨批次符号，本地最小实现 + TODO(接线)）                      */
/* ------------------------------------------------------------------ */

// [注入点] we → logDebug（bundle 8089 行，签名 (e, t = { level: "debug" })）。
// TODO(接线): 接回全局 debug 日志通道。
function logDebug(message: string): void {
  void message;
}

// [注入点] ol → logTelemetryEvent（bundle 16254 行）。
// TODO(接线): 接回遥测事件通道。
function logTelemetryEvent(eventName: string, data: Record<string, unknown>): void {
  void eventName;
  void data;
}

// [注入还原] tg/nu → reportFeatureOk/reportFeatureBad（bundle 16270-16280，pf 模块）：
// 写 tengu_feature_ok / tengu_feature_bad（GB → 错误码格式化，bundle 129-132，随 nu 一并还原）。
function reportFeatureOk(featureName: string, data: Record<string, unknown> = {}): void {
  logTelemetryEvent("tengu_feature_ok", { ...data, feature_name: featureName });
}
function formatErrorCode(errorCode: unknown): string | undefined {
  if (typeof errorCode !== "string") return undefined;
  return /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(errorCode) ? errorCode : "nonconforming";
}
function reportFeatureBad(featureName: string, errorCode: string, data: Record<string, unknown> = {}): void {
  logTelemetryEvent("tengu_feature_bad", { ...data, feature_name: featureName, error_code: formatErrorCode(errorCode) });
}

// [注入还原] ge → getErrorCode（bundle 115-118）。
function getErrorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  return undefined;
}

// [注入还原] bd/ynt → normalizeErrorCode（bundle 119-126）。
function normalizeErrorCode(error: unknown): string | undefined {
  const code = getErrorCode(error);
  return code && /^[A-Z][A-Z0-9_]{0,63}$/.test(code) ? code : undefined;
}

// [注入点] Th → isDisklessSession（bundle 5347：dH.host.launchOptions.diskless()）。
// 接线到 src/core/launchOptions 的磁盘无后端检测（同一 diskless 家族）。
function isDisklessSession(): boolean {
  return isDisklessBackendActive();
}

// [注入点] _t → getPlatformName（bundle 17215：宿主信息的 getPlatform()）。
// TODO(接线): 接回宿主信息批次；占位按 process.platform 推导（linux / wsl / macos / windows / 其他）。
function getPlatformName(): string {
  switch (process.platform) {
    case "linux": {
      return process.env.WSL_DISTRO_NAME || process.env.WSL_INTEROP ? "wsl" : "linux";
    }
    case "darwin":
      return "macos";
    case "win32":
      return "windows";
    default:
      return process.platform;
  }
}

// [注入点] Ns/dH.host → HOST_KEY（bundle 5318-5319：Ns(e) = e.of(dH.host)）。
// TODO(接线): 替换为宿主上下文单例对象。
const HOST_KEY: object = {};

/* ------------------------------------------------------------------ */
/* 类型与常量（bundle 21256-21264、21454-21477）                       */
/* ------------------------------------------------------------------ */

/** Bye 的返回：/proc/self/cgroup 中 memory 层级的挂载信息。 */
interface ProcCgroupHierarchy {
  mountRoot: string;
  path: string;
  v2: boolean;
}

/** FUt 的返回：工具 cgroup 目录布局（reuse = 命中已含 Hye 的自有 cgroup）。 */
export interface CgroupLayout {
  dir: string;
  v2: boolean;
  reuse: boolean;
  selfDir: string;
}

/** cgroup 文件 IO 面（kUt/Yye 的可注入默认参数）。 */
export interface CgroupIo {
  exists(path: string): boolean;
  mkdirSync(path: string): void;
  writeFileSync(path: string, data: string): void;
  rmdirSync?(path: string): void;
}

/** Hye → CGROUP_DIR_NAME：工具 cgroup 目录名。 */
const CGROUP_DIR_NAME = "claude-code-bash";
/** Gye → CGROUP_1GIB_BYTES：1 GiB。 */
const CGROUP_1GIB_BYTES = 1073741824;
/** xUt → CGROUP_MIN_CAP_BYTES：默认上限的最低门槛（init 时 = Gye）。 */
const CGROUP_MIN_CAP_BYTES = CGROUP_1GIB_BYTES;
/** xK → CGROUP_CLASSES：受 cgroup 管辖的工具类别（init 顺序逐字保留）。 */
const CGROUP_CLASSES: readonly string[] = ["mcp", "lsp", "hooks", "plugin", "tmux", "helper", "agent"];

/* ------------------------------------------------------------------ */
/* Wye/AK（bundle 21245-21255）：设置读取器注册表                      */
/* ------------------------------------------------------------------ */

/** 宿主/测试注入的设置读取器形状（AK.read 透传）。 */
export type CgroupSettingReader = (feature: string, value: unknown) => unknown;

/** Wye → CgroupReaderRegistry：cgroup 相关设置读取器注册表（register 返回旧 reader）。 */
export class CgroupReaderRegistry {
  reader: CgroupSettingReader | null = null;
  /** 区域外预留字段（本 build 未接线，原样保留）。 */
  subscribeRefresh: unknown = null;

  register(reader: CgroupSettingReader): CgroupSettingReader | null {
    const previous = this.reader;
    this.reader = reader;
    return previous;
  }

  read(feature: string, value: unknown): unknown {
    return this.reader ? this.reader(feature, value) : value;
  }
}

/** AK：cgroup 设置读取器注册表单例。 */
export const cgroupReaderRegistry = new CgroupReaderRegistry();

/* ------------------------------------------------------------------ */
/* Kye/qye（bundle 21256-21264）：工具 cgroup 状态                     */
/* ------------------------------------------------------------------ */

/** Kye → ToolCgroupState：单宿主 cgroup 状态。 */
class ToolCgroupState {
  dir: string | null | undefined = undefined;
  layout: CgroupLayout | undefined = undefined;
  limit = 0;
  activatedClasses = new Set<string>();
  /** 区域外预留字段（本 build 未接线，原样保留）。 */
  pendingPids = new Map<unknown, unknown>();
  /** 区域外预留字段（本 build 未接线，原样保留）。 */
  pendingUnsubscribe: (() => void) | undefined = undefined;
  oomKillsSeen: number | undefined = undefined;
}

// qye：按 host memo 的状态单例（lt → src/core/noWorkingDirError.ts 的 PerObjectMemo）。
const toolCgroupStateMemo = new PerObjectMemo<ToolCgroupState>(() => new ToolCgroupState());

/** Ns(qye) → toolCgroupState()：当前宿主的状态单例。 */
function toolCgroupState(): ToolCgroupState {
  return toolCgroupStateMemo.of(HOST_KEY);
}

/* ------------------------------------------------------------------ */
/* /proc 解析与布局（bundle 21230-21244、21427-21439）                 */
/* ------------------------------------------------------------------ */

/** Bye → parseProcCgroup：解析 /proc/self/cgroup 文本 → memory 层级（v1 memory 控制器优先，否则 v2 `0::`）。 */
export function parseProcCgroup(content: string): ProcCgroupHierarchy | undefined {
  let v2Path: string | undefined;
  for (const line of content.split("\n")) {
    const [hierarchyId, controllerList, ...rest] = line.split(":");
    if (controllerList === undefined || rest.length === 0) continue;
    const entryPath = rest.join(":");
    if (controllerList.split(",").includes("memory")) {
      return { mountRoot: "/sys/fs/cgroup/memory", path: entryPath, v2: false };
    }
    if (hierarchyId === "0" && controllerList === "") v2Path = entryPath;
  }
  return v2Path === undefined ? undefined : { mountRoot: "/sys/fs/cgroup", path: v2Path, v2: true };
}

/** CK → readProcStatFieldAfterComm：取 /proc/<pid>/stat 中 comm 之后第 19 列（区域外 110895 行消费）。 */
export function readProcStatFieldAfterComm(stat: string): string {
  return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
}

/** UUt → layoutFromProcCgroup：由 /proc/self/cgroup 文本解析工具 cgroup 布局。 */
function layoutFromProcCgroup(content: string): CgroupLayout | undefined {
  const hierarchy = parseProcCgroup(content);
  if (!hierarchy) return undefined;
  return resolveCgroupDir(
    hierarchy.mountRoot,
    hierarchy.path,
    hierarchy.v2 ? path.posix.dirname(hierarchy.path) : hierarchy.path,
    hierarchy.v2,
  );
}

/** FUt → resolveCgroupDir：路径已含 Hye → 复用自有 cgroup；否则在父路径下建 `.../claude-code-bash`。 */
function resolveCgroupDir(mountRoot: string, cgroupPath: string, parentPath: string, v2: boolean): CgroupLayout {
  const isOwnCgroup = cgroupPath.split("/").includes(CGROUP_DIR_NAME);
  const selfDir = path.posix.join(mountRoot, cgroupPath, ".");
  return isOwnCgroup
    ? { dir: selfDir, v2, reuse: true, selfDir }
    : { dir: path.posix.join(mountRoot, parentPath, CGROUP_DIR_NAME), v2, reuse: false, selfDir };
}

/* ------------------------------------------------------------------ */
/* 上限计算（bundle 21440-21453）                                      */
/* ------------------------------------------------------------------ */

/** $Ut → defaultCapBytes：host 总内存扣除 max(2 GiB, 15%) 后向下取整。 */
function defaultCapBytes(totalMemoryBytes: number): number {
  return Math.floor(totalMemoryBytes - Math.max(2 * CGROUP_1GIB_BYTES, totalMemoryBytes * 0.15));
}

/** BUt → resolveLimitBytes：显式上限优先；否则用默认上限且必须达到最低门槛。 */
function resolveLimitBytes(explicitLimit: number | undefined, totalMemoryBytes: number): number | undefined {
  if (explicitLimit !== undefined) return explicitLimit;
  const capped = defaultCapBytes(totalMemoryBytes);
  return capped >= CGROUP_MIN_CAP_BYTES ? capped : undefined;
}

/** HUt → parseSizeLimit：解析 `(\d+(\.\d+)?)\s*([kmgt]?)(i?b)?` 形式的大小串（大小写不敏感）→ 字节数。 */
function parseSizeLimit(raw: string | undefined): number | undefined {
  const match = /^(\d+(?:\.\d+)?)\s*([kmgt]?)(?:i?b)?$/i.exec(raw?.trim() ?? "");
  if (!match) return undefined;
  const bytes = Math.floor(Number(match[1]) * 1024 ** " kmgt".indexOf((match[2] || " ").toLowerCase()));
  return bytes >= 1 ? bytes : undefined;
}

/* ------------------------------------------------------------------ */
/* 目录 IO（bundle 21319-21342、21408-21426）                          */
/* ------------------------------------------------------------------ */

/** RUt → pathExists：statSync(throwIfNoEntry) 存在性检查。 */
function pathExists(target: string): boolean {
  return fs.statSync(target, { throwIfNoEntry: false }) !== undefined;
}

/** kUt/Yye 的默认 IO 面（原样解绑引用 fs 方法，与源一致）。 */
function defaultCgroupIo(): CgroupIo {
  return { exists: pathExists, mkdirSync: fs.mkdirSync, writeFileSync: fs.writeFileSync, rmdirSync: fs.rmdirSync };
}

/** Yye → writeCgroupLimit：mkdir（EEXIST 容忍）+ 写 memory.max（v2）/ memory.limit_in_bytes（v1）；
 *  目录为本次新建而写失败时尝试 rmdir 回滚后重抛。 */
function writeCgroupLimit(layout: CgroupLayout, limitBytes: number, io: CgroupIo = defaultCgroupIo()): void {
  if (layout.reuse) return;
  let createdDir = true;
  try {
    io.mkdirSync(layout.dir);
  } catch (error) {
    if (getErrorCode(error) !== "EEXIST") throw error;
    createdDir = false;
  }
  try {
    io.writeFileSync(path.posix.join(layout.dir, layout.v2 ? "memory.max" : "memory.limit_in_bytes"), String(limitBytes));
  } catch (error) {
    if (createdDir) {
      try {
        io.rmdirSync?.(layout.dir);
      } catch {}
    }
    throw error;
  }
}

/** kUt → ensureCgroupDirExists：目录存在则复用；消失（非 reuse 布局）则重建；重建失败置空并遥测。 */
function ensureCgroupDirExists(state: ToolCgroupState, io: CgroupIo = defaultCgroupIo()): string | undefined {
  if (state.dir === undefined || state.dir === null) return undefined;
  try {
    if (io.exists(state.dir)) return state.dir;
    if (state.layout === undefined || state.layout.reuse) throw Error("enclosing tool cgroup is gone");
    writeCgroupLimit(state.layout, state.limit, io);
    logDebug(`tool cgroup: ${state.dir} vanished; re-created`);
    logTelemetryEvent("tengu_tool_cgroup", { status: "recreated" });
    return state.dir;
  } catch (error) {
    state.dir = null;
    logDebug(`tool cgroup: disabled (dir vanished: ${getErrorCode(error) ?? error})`);
    logTelemetryEvent("tengu_tool_cgroup", { status: "vanished" });
    return undefined;
  }
}

/* ------------------------------------------------------------------ */
/* 初始化与类别闸门（bundle 21265-21318、21343-21376）                 */
/* ------------------------------------------------------------------ */

/** AUt → ensureToolCgroupDir：确保工具 cgroup 目录就绪（结果按 host memo；null = 已判定禁用）。 */
function ensureToolCgroupDir(): string | undefined {
  const state = toolCgroupState();
  if (state.dir !== undefined) return state.dir ?? undefined;
  if (isDisklessSession()) {
    state.dir = null;
    return;
  }
  const platform = getPlatformName();
  if (platform !== "linux" && platform !== "wsl") {
    state.dir = null;
    return;
  }
  const limitText = (envProxy.CLAUDE_CODE_TOOL_MEMORY_LIMIT as string | undefined)?.trim().toLowerCase();
  if (limitText && (isFalsyEnvValue(limitText) || limitText === "none")) {
    state.dir = null;
    return;
  }
  const explicitLimit = parseSizeLimit(limitText);
  if (explicitLimit === undefined && cgroupReaderRegistry.read("tengu_tool_memory_cgroup", false) !== true) return;
  try {
    const layout = layoutFromProcCgroup(fs.readFileSync("/proc/self/cgroup", "utf8"));
    if (!layout) throw Error("no memory cgroup hierarchy");
    const limitBytes = resolveLimitBytes(explicitLimit, os.totalmem());
    if (limitBytes === undefined) {
      state.dir = null;
      logDebug("tool cgroup: disabled (host too small for the default cap)");
      logTelemetryEvent("tengu_tool_cgroup", { status: "host_too_small" });
      return;
    }
    writeCgroupLimit(layout, limitBytes);
    state.dir = layout.dir;
    state.layout = layout;
    state.limit = limitBytes;
    logDebug(`tool cgroup: ${layout.dir} ${layout.reuse ? "(nested: already capped, reusing our own)" : `limit=${limitBytes}`}`);
    reportFeatureOk("shell_memory_cgroup");
    logTelemetryEvent(
      "tengu_tool_cgroup",
      layout.reuse ? { status: "nested" } : { status: "enabled", limit_bytes: limitBytes },
    );
  } catch (error) {
    state.dir = null;
    logDebug(`tool cgroup: disabled (${getErrorCode(error) ?? error})`);
    reportFeatureBad("shell_memory_cgroup", normalizeErrorCode(error) ?? "no_hierarchy");
    logTelemetryEvent("tengu_tool_cgroup", { status: "disabled" });
  }
  return state.dir ?? undefined;
}

/** OUt → excludedCgroupClasses：排除类别集合（默认补 mcp，除非 mcp 显式关闭 cgroup）。 */
function excludedCgroupClasses(): Set<string> {
  const excludeRaw = (envProxy.CLAUDE_CODE_TOOL_MEMORY_CGROUP_EXCLUDE as string | undefined)?.trim();
  const excluded = parseExcludedClasses(excludeRaw);
  if (excluded.has("mcp") || !isMcpCgroupOptedOut(!excludeRaw)) return excluded;
  return new Set([...excluded, "mcp"]);
}

/** PUt → parseExcludedClasses：env 串 → 类别集合；否则 tengu_tool_cgroup_exclude_classes 数组；否则全类别。 */
function parseExcludedClasses(excludeRaw: string | undefined): Set<string> {
  if (excludeRaw) return normalizeClassSet(excludeRaw.split(","));
  const setting = cgroupReaderRegistry.read("tengu_tool_cgroup_exclude_classes", null);
  if (Array.isArray(setting)) return normalizeClassSet(setting);
  return new Set(CGROUP_CLASSES);
}

/** IUt → isMcpCgroupOptedOut：CLAUDE_CODE_MCP_MEMORY_CGROUP 显式关闭，或（env 未设且）设置项为 false。 */
function isMcpCgroupOptedOut(envUnset: boolean): boolean {
  const mcpRaw = (envProxy.CLAUDE_CODE_MCP_MEMORY_CGROUP as string | undefined)?.trim().toLowerCase();
  if (mcpRaw && (isFalsyEnvValue(mcpRaw) || mcpRaw === "none")) return true;
  return envUnset && cgroupReaderRegistry.read("tengu_mcp_memory_cgroup", null) === false;
}

/** jye → normalizeClassSet：类别归一化（小写 trim；"all-new" 展开为全类别）。 */
function normalizeClassSet(entries: Iterable<unknown>): Set<string> {
  const normalized = new Set<string>();
  for (const entry of entries) {
    const name = typeof entry === "string" ? entry.trim().toLowerCase() : "";
    if (name === "all-new") {
      CGROUP_CLASSES.forEach((cls) => normalized.add(cls));
      continue;
    }
    const known = CGROUP_CLASSES.find((cls) => cls === name);
    if (known !== undefined) normalized.add(known);
  }
  return normalized;
}

/** TUt → getToolCgroupDir：按工具类别取 cgroup 目录（"shell" 永不排除；首次启用遥测 class_enabled）。 */
function getToolCgroupDir(toolClass: string): string | undefined {
  if (ensureToolCgroupDir() === undefined) return undefined;
  if (toolClass !== "shell" && excludedCgroupClasses().has(toolClass)) return undefined;
  const state = toolCgroupState();
  const dir = ensureCgroupDirExists(state);
  if (dir === undefined) return undefined;
  checkOomKills(state);
  if (!state.activatedClasses.has(toolClass)) {
    state.activatedClasses.add(toolClass);
    logTelemetryEvent("tengu_tool_cgroup", { status: "class_enabled", class: toolClass });
  }
  return dir;
}

/* ------------------------------------------------------------------ */
/* OOM 遥测（bundle 21377-21407）                                      */
/* ------------------------------------------------------------------ */

/** DUt → parseOomKillCount：从 memory.events 文本解析 `oom_kill N`。 */
function parseOomKillCount(content: string): number | undefined {
  const match = /^oom_kill (\d+)$/m.exec(content);
  return match ? Number.parseInt(match[1], 10) : undefined;
}

/** LUt → memoryEventsPath：v2 → memory.events；v1 → memory.oom_control。 */
function memoryEventsPath(layout: CgroupLayout): string {
  return path.posix.join(layout.dir, layout.v2 ? "memory.events" : "memory.oom_control");
}

/** Vye → readFileUtf8：默认 cgroup 文件读取器。 */
function readFileUtf8(filePath: string): string {
  return fs.readFileSync(filePath, "utf8");
}

/** NUt → readOomKillCount：读 oom_kill 计数（读失败 → undefined）。 */
function readOomKillCount(filePath: string, read: (filePath: string) => string = readFileUtf8): number | undefined {
  try {
    return parseOomKillCount(read(filePath));
  } catch {
    return undefined;
  }
}

/** MUt → checkOomKills：oom_kill 计数上涨时遥测（reuse 布局与无目录时跳过）。 */
function checkOomKills(
  state: ToolCgroupState,
  read: (filePath: string) => string = readFileUtf8,
  oomKills?: number,
): void {
  try {
    const layout = state.layout;
    if (!state.dir || layout === undefined || layout.reuse) return;
    const seen = oomKills ?? readOomKillCount(memoryEventsPath(layout), read);
    if (seen === undefined) return;
    const previous = state.oomKillsSeen;
    state.oomKillsSeen = seen;
    if (previous === undefined || seen <= previous) return;
    logDebug(`tool cgroup: OOM killer fired ${seen - previous} time(s) in ${layout.dir} since last check`);
    logTelemetryEvent("tengu_tool_cgroup", {
      status: "oom_kill",
      oom_kills: seen - previous,
      cgroup_v2: layout.v2,
    });
  } catch (error) {
    logDebug(`tool cgroup: oom_kill check skipped (${error})`);
  }
}

/* ------------------------------------------------------------------ */
/* spawn 选项（bundle 21373-21376、21478-21480）                       */
/* ------------------------------------------------------------------ */

/** RP → spawnCgroupOptions：类别可入 cgroup → { cgroup: dir }；否则 {}。 */
export function spawnCgroupOptions(toolClass: string): { cgroup?: string } {
  const dir = getToolCgroupDir(toolClass);
  return dir === undefined ? {} : { cgroup: dir };
}

/** kK → toolCgroupSpawnOptions：useToolMemoryCgroup/toolCgroupClass → cgroup spawn 选项。 */
export function toolCgroupSpawnOptions({
  useToolMemoryCgroup = true,
  toolCgroupClass = "helper",
}: {
  useToolMemoryCgroup?: boolean;
  toolCgroupClass?: string;
}): { cgroup?: string } {
  return useToolMemoryCgroup ? spawnCgroupOptions(toolCgroupClass) : {};
}
