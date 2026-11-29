/**
 * filterAudit —— git filter.\* 配置审计与中和（原始符号:
 * bundle.pretty.js 57169-57298 + 24497-24515 的 ki）。
 *
 * 职责：worktree 创建等 git 子进程启动前，检查仓库本地/worktree 配置中的
 * `filter.<name>.*`（clean/smudge/process/required —— 可执行任意命令的
 * 检出钩子），返回需要用 `-c` 覆盖置空的参数；同时拒绝条件包含
 * （includeif.path）与 LFS 自定义传输器（lfs.customtransfer/lfs.standalone
 * /lfs.extension）。这是同步 .git 探测（gitLayoutProbe）的执行侧配套。
 *
 * 命名对照：
 *   j5t→FILTER_KEY_RE  r0e→normalizeKeyForMatch  z5t→filterNamesOf
 *   G5t→neutralizeArgsFor  o0e→MAX_CONFIG_BYTES=1MiB  W5t→CONFIG_TIMEOUT_MS=5000
 *   K5t→GIT_TRACE_ENV（14 个 GIT_TRACE* 置 0） l0e→SETTINGS_NOTE
 *   q5t→INCLUDEIF_RE  i0e→LFS_UNSAFE_KEY_RE  V5t→CLIP_HEAD_TAIL
 *   s0e→clipKeyForReport（pke 引号截断 + TR 反转）
 *   c0e→auditFilters  Y5t→defaultRun  Z5t→collectConfigEntries
 *   a0e→readConfigScope  X5t→continuedKeysOf
 *   ki→SAFE_GIT_BASE_ARGS（=gitEnvHardening 既有 SAFE_GIT_BASE_ARGS 同体）
 *   yr→buildIsolatedGitEnv（gitEnvHardening）
 *   TR→reverseString（本地 5 行实现，供报告截断显示尾部）
 *   e0e→pinGitLayout（gitLayoutProbe 已还原）
 *
 * 可观察字符串（fatal 匹配 3 条、中和 4 键、trace 环境名）逐字一致。
 */

import { buildSafeGitEnv, SAFE_GIT_BASE_ARGS } from "./gitEnvHardening";
import { pinGitLayout } from "./gitLayoutProbe";

/** `j5t`：filter.<name>.<verb> 键匹配（is/s 双旗） */
export const FILTER_KEY_RE = /^filter\.(.*)\.(?:clean|smudge|process|required)$/is;

/** `r0e`：NFKD + 去组合标记 + 小写（对抗同形/组合字符混淆） */
export function normalizeKeyForMatch(key: string): string {
  return key
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase();
}

/** `z5t`：键集 → 去重 filter 名列表 */
export function filterNamesOf(keys: Iterable<string>): string[] {
  return [...new Set(Array.from(keys).flatMap((key) => {
    const match = FILTER_KEY_RE.exec(key)?.[1];
    return match === undefined ? [] : [match];
  }))];
}

/** `G5t`：filter 名 → 中和 -c 参数（clean/smudge/process 置空、required 置 false） */
export function neutralizeArgsFor(names: string[]): Array<[string, string]> {
  return names.flatMap((name) => [
    [`filter.${name}.clean`, ""],
    [`filter.${name}.smudge`, ""],
    [`filter.${name}.process`, ""],
    [`filter.${name}.required`, "false"],
  ]);
}

/** `o0e/W5t`：配置读取上限（1MiB / 5s） */
export const MAX_CONFIG_BYTES = 1048576;
export const CONFIG_TIMEOUT_MS = 5000;

/** `K5t`：GIT_TRACE* 全关环境 */
export const GIT_TRACE_ENV: Readonly<Record<string, string>> = Object.fromEntries(
  [
    "GIT_TRACE",
    "GIT_TRACE_SETUP",
    "GIT_TRACE_PACKET",
    "GIT_TRACE_PACKFILE",
    "GIT_TRACE_PACK_ACCESS",
    "GIT_TRACE_PERFORMANCE",
    "GIT_TRACE_SHALLOW",
    "GIT_TRACE_CURL",
    "GIT_TRACE_REFS",
    "GIT_TRACE_FSMONITOR",
    "GIT_TRACE_WORKING_TREE_ENCODING",
    "GIT_TRACE2",
    "GIT_TRACE2_EVENT",
    "GIT_TRACE2_PERF",
  ].map((name) => [name, "0"]),
);

/** `l0e`：unsafe_key 时的用户指引 */
export const SETTINGS_NOTE =
  "if that setting is yours, move it to your global git config; if you don't recognize it, remove it from the repository's config, since a tool or checkout you don't trust may have written it";

/** `q5t`：条件包含键 */
const INCLUDEIF_RE = /^includeif\..*\.path$/s;
/** `i0e`：LFS 自定义传输/扩展键 */
const LFS_UNSAFE_KEY_RE = /lfs.customtransfer..+?.path|^lfs\.(?:.*\.)?standalonetransferagent$|^lfs\.extension\./su;
/** `V5t`：报告截断头尾 */
const CLIP_HEAD_TAIL = { head: 60, tail: 40 };

/** `TR`：字符串反转（供尾部显示） */
function reverseString(text: string): string {
  return Array.from(text).reverse().join("");
}

/** `s0e`：报告用键截断（反转后取尾部 head/tail 再反转回来 = pke(TR(e), clip) 等价） */
export function clipKeyForReport(key: string): string {
  const reversed = reverseString(key);
  const clipped = reversed.length > CLIP_HEAD_TAIL.head + CLIP_HEAD_TAIL.tail
    ? `${reversed.slice(0, CLIP_HEAD_TAIL.head)}…${reversed.slice(-CLIP_HEAD_TAIL.tail)}`
    : reversed;
  return reverseString(clipped);
}

/** git 执行结果形态（与 ExecResult 对齐的本地形态） */
export interface GitRunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  maxBufferExceeded?: boolean;
  timedOut?: boolean;
}

export type GitRunner = (args: string[], options: { cwd: string; env: Record<string, string | undefined>; extendEnv?: boolean; timeout: number; maxBuffer: number }) => Promise<GitRunResult>;

/** `Y5t`：默认 runner（host 进程直接执行；stdin ignore） */
export const defaultRun: GitRunner = async (args, options) => {
  const { execFile } = await import("child_process");
  const { promisify } = await import("util");
  try {
    const { stdout, stderr } = await promisify(execFile)("git", args, {
      cwd: options.cwd,
      env: { ...(options.extendEnv === false ? {} : process.env), ...options.env },
      timeout: options.timeout,
      maxBuffer: options.maxBuffer,
      windowsHide: true,
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const err = error as { code?: number | null; stdout?: string; stderr?: string; killed?: boolean; signal?: string };
    const stopped = err.killed === true;
    return {
      code: err.code ?? null,
      stdout: typeof err.stdout === "string" ? err.stdout : "",
      stderr: typeof err.stderr === "string" ? err.stderr : "",
      timedOut: stopped && err.signal === "SIGTERM",
    };
  }
};

export interface CollectOptions {
  args?: string[];
  pin?: { gitDir: string; workTree: string | null; commonDir: string };
  envPins?: Record<string, string | undefined>;
  base?: string;
  run?: GitRunner;
}

/** `X5t`：一条 [key, value] 展开为续行后的全部键名（值内 \n 续行含多键） */
function continuedKeysOf([key, value]: [string, string | null]): string[] {
  const line = value === null ? key : `${key}=${value}`;
  return line
    .split("\n")
    .flatMap((part) => {
      const eq = part.indexOf("=");
      return eq === -1 ? [] : [part.slice(0, eq).trim()];
    });
}

/** `a0e`：读单 scope（--local / --worktree）的 `-z --list` 条目；已知的 128/129 缺失形态 → [] */
async function readConfigScope(dir: string, scope: string, { args, envPins, base, pin, run }: { args: string[]; envPins: Record<string, string | undefined>; base?: string; pin: CollectOptions["pin"]; run: GitRunner }): Promise<Array<[string, string | null]> | null> {
  const { code, stdout, stderr, maxBufferExceeded } = await run(
    [...args, ...SAFE_GIT_BASE_ARGS, "config", scope, "--includes", "-z", "--list"],
    {
      cwd: dir,
      env: buildSafeGitEnv({ ...envPins, ...GIT_TRACE_ENV }, { repository: pin }),
      ...(base !== undefined && { extendEnv: false }),
      timeout: CONFIG_TIMEOUT_MS,
      maxBuffer: MAX_CONFIG_BYTES,
    },
  );
  if (maxBufferExceeded === true || Buffer.byteLength(stdout) >= MAX_CONFIG_BYTES) return null;
  const trimmedStderr = stderr.replace(/\n+$/, "");
  const fatalAt = trimmedStderr.search(/^fatal: /m);
  const fatalText = fatalAt === -1 ? trimmedStderr : trimmedStderr.slice(fatalAt);
  if (
    code === 128 &&
    /^fatal: unable to read config file '[^\n]*config(?:\.worktree)?': No such file or directory$/.test(fatalText)
  ) {
    return [];
  }
  if (
    scope === "--worktree" &&
    code === 128 &&
    /^fatal: --worktree cannot be used with multiple working trees unless the config\nextension worktreeConfig is enabled\. Please read "CONFIGURATION FILE"\nsection in "git help worktree" for details$/.test(fatalText)
  ) {
    return [];
  }
  if (scope === "--worktree" && code === 129 && /unknown option `worktree'/.test(stderr)) return [];
  if (code !== 0) return null;
  return stdout
    .split("\x00")
    .filter((entry) => entry !== "")
    .map((entry) => {
      const newline = entry.indexOf("\n");
      return newline === -1 ? [entry, null] : [entry.slice(0, newline), entry.slice(newline + 1)];
    });
}

export type AuditFailure = { ok: false; reason: "config_unreadable" | "conditional_include" | "filter_name_unrepresentable" | "unsafe_key"; key?: string; lfsKey?: string };
export type AuditSuccess = { ok: true; entries: Array<[string, string | null]>; args?: Array<[string, string]> };

/** `Z5t`：收集 local+worktree 配置条目并检查条件包含 / LFS 不安全键 */
export async function collectConfigEntries(dir: string, options: CollectOptions = {}): Promise<AuditFailure | AuditSuccess> {
  const args = options.args ?? [];
  const state = {
    args,
    envPins: options.envPins ?? {},
    base: options.base,
    pin: args.length > 0 ? undefined : (options.pin ?? pinGitLayout(dir)),
    run: options.run ?? defaultRun,
  };
  const localEntries = await readConfigScope(dir, "--local", state);
  if (localEntries === null) return { ok: false, reason: "config_unreadable" };
  const worktreeEntries = await readConfigScope(dir, "--worktree", state);
  if (worktreeEntries === null) return { ok: false, reason: "config_unreadable" };
  const entries = [...localEntries, ...worktreeEntries];
  for (const entry of entries) {
    const [key] = entry;
    if (INCLUDEIF_RE.test(normalizeKeyForMatch(key))) return { ok: false, reason: "conditional_include" };
    for (const candidate of [...new Set([key, ...continuedKeysOf(entry)])]) {
      if (LFS_UNSAFE_KEY_RE.test(candidate) || LFS_UNSAFE_KEY_RE.test(normalizeKeyForMatch(candidate))) {
        return { ok: false, reason: "unsafe_key", key: clipKeyForReport(key), ...(candidate === key ? {} : { lfsKey: clipKeyForReport(candidate) }) };
      }
    }
  }
  return { ok: true, entries };
}

/** `c0e`：filter 审计入口 —— 名单可表示则返回 -c 中和参数 */
export async function auditFilters(dir: string, options: CollectOptions = {}): Promise<AuditFailure | { ok: true; args: string[] }> {
  const collected = await collectConfigEntries(dir, options);
  if (!collected.ok) return collected;
  const names = filterNamesOf(collected.entries.map(([key]) => key));
  if (names.some((name) => name.includes("=") || name.includes("\n"))) {
    return { ok: false, reason: "filter_name_unrepresentable" };
  }
  return { ok: true, args: neutralizeArgsFor(names).flatMap(([key, value]) => ["-c", `${key}=${value}`]) };
}

void SETTINGS_NOTE;
