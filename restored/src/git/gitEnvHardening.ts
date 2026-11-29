/**
 * git 环境净化与安全调用注入层。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 24425-24442   xHt/S5 → normalizeGateValue / FlagGateLatcher（实验 flag 读取锁存器，模块 `ls`）
 *   - 24444-24446   yr     → buildSafeGitEnv（安全 git env：禁 locale 泄漏、禁 ssh（无显式许可时））
 *   - 24448-24451   w5     → buildRestrictedGitEnv（受限 git env：只保留 GIT_NO_REPLACE_OBJECTS 与白名单键）
 *   - 24453-24467   Sve    → buildIsolatedGitEnv（GIT_* 隔离集合擦除 + repository 覆盖）
 *   - 24469-24479   DHt    → mergeGitConfigParameters（GIT_ALLOW_PROTOCOL 校验 + 防 remote alias 注入）
 *   - 24481-24492   LHt    → sanitizePathEnvVars（PATH 只留绝对路径段，空则 /dev/null 或 \\.\nul）
 *   - 24514-24536   ls 模块 init：净化常量（ki/C2r/E5/_ve/yve/AHt/THt/kHt/x2r/v5/bve/RHt/OHt/PHt/IHt）
 *   - 24538         C5     → GIT_ALTERNATE_REFS_COMMAND_SCRIPT
 *   - 24540         Eve    → noopModuleInit（[还原省略]）
 *   - 24560-24590   Cve/jHt/vve → getGitDevNullPath / readCozyParasolFlag / buildSafeGitConfigPairs
 *   - 24592-24606   WHt/zI → filterSafeGitEnv / buildSafeGitInvocation（-c 注入 + GIT_CONFIG_KEY_n 重写 + env 净化）
 *   - 24608-24623   Ave/qHt → findConfigValuePositions / rewriteHooksPathArgs（用户 -c core.hooksPath 重写）
 *   - 24625-24655   GI/A5/cx/VHt/Tve → buildCredentialSafeEnv / unsetMatchingEnv / getEnvCaseInsensitive / hasEnvKey / appendGitConfigEntries
 *   - 24657-24716   XHt/JHt/wve/QHt/Rve/x5/ejt/tjt/njt/rjt → GIT_SSH_COMMAND 净化（BatchMode/StrictHostKeyChecking、plink -batch、变体识别）
 *   - 24718-24745   常量区（Fb/jI/NHt/MHt/UHt/FHt/$Ht/xve/BHt/HHt/zHt/GHt/KHt/HI/YHt/ZHt/kve）
 *   - 24747-24779   $b 模块 init（[还原省略]：仅模块依赖装载，无运行时代码）
 *
 * 区间外跳过：22841-24427 为 vendor（lodash 等）；24781 起为 execGit 主执行器（见 execGit.ts）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   xHt  → normalizeGateValue            S5   → FlagGateLatcher
 *   yr   → buildSafeGitEnv               w5   → buildRestrictedGitEnv
 *   Sve  → buildIsolatedGitEnv           DHt  → mergeGitConfigParameters
 *   LHt  → sanitizePathEnvVars           ki   → SAFE_GIT_BASE_ARGS
 *   Ub   → GIT_IGNORE_SUBMODULES_ARG     BI   → GIT_NO_OPTIONAL_LOCKS_ARG
 *   C2r  → GIT_STATUS_ARGS               E5   → GIT_LFS_SKIP_SMUDGE_ENV
 *   _ve  → GIT_PROBE_CONFIG_PARAMS       yve  → GIT_DISABLING_CONFIG_PARAMS_JOINED
 *   AHt  → SAFE_GIT_ENV_BASE             THt  → C_LOCALE_ENV
 *   kHt  → GIT_SSH_DISABLED_ENV          x2r  → RESTRICTED_GIT_BASE_ARGS
 *   v5   → GIT_LOCATION_ENV_KEYS         bve  → GIT_ISOLATED_ENV_KEYS
 *   RHt  → GIT_CONFIG_KV_PATTERN         OHt  → GIT_CONFIG_KV_PATTERN_CI
 *   PHt  → GIT_ISOLATED_ENV_KEY_SET      IHt  → RESTRICTED_ENV_PRESERVED_KEYS
 *   C5   → GIT_ALTERNATE_REFS_COMMAND_SCRIPT  Eve → noopModuleInit
 *   Cve  → getGitDevNullPath             jHt  → readCozyParasolFlag
 *   HHt  → cozyParasolLatch              vve  → buildSafeGitConfigPairs
 *   WHt  → filterSafeGitEnv              zI   → buildSafeGitInvocation
 *   Ave  → findConfigValuePositions      qHt  → rewriteHooksPathArgs
 *   GI   → buildCredentialSafeEnv        A5   → unsetMatchingEnv
 *   cx   → getEnvCaseInsensitive         VHt  → hasEnvKey
 *   Tve  → appendGitConfigEntries        XHt  → getSshVariantFlags
 *   JHt  → setSshCommandEnv              wve  → sanitizeSshCommand
 *   QHt  → chooseSshCommand              Rve  → sanitizeSshEnvForWindows
 *   x5   → nonEmptyOrUndefined           ejt  → detectSshVariant
 *   tjt  → sshExecutableBasename         njt  → hasPlinkBatchFlag
 *   rjt  → firstCommandToken             wo   → upToFirst（跨批次帮手，见注入点）
 *   Fb   → GIT_UPLOAD_PACK_ARG           jI   → ALTERNATE_REFS_CONFIG_ARGS
 *   NHt  → LOG_FORMAT_CONFIG_PAIRS       MHt  → GC_MAINTENANCE_CONFIG_PAIRS
 *   UHt  → DIFF_AUTOREFRESH_CONFIG_PAIR  FHt  → CORE_HOOKS_PATH_DEV_NULL_PATTERN
 *   $Ht  → GIT_HOOK_NAMES                xve  → HOOK_DISABLED_CONFIG_PAIRS
 *   BHt  → COZY_PARASOL_FLAG             zHt  → REPO_HOOK_CONFIG_KEYS
 *   GHt  → SAFE_GIT_ENV_SKELETON         KHt  → OPTION_WITH_VALUE_ARGS
 *   HI   → CREDENTIAL_ENV_OVERRIDES      YHt  → SSH_STRICT_HOST_KEY_FLAGS
 *   ZHt  → SSH_BATCH_MODE_FLAG           kve  → PLINK_BATCH_FLAG
 *   mg   → path（require("path")）       $I   → lodash.omitBy
 *
 * 注入点（跨批次符号，见下方标注）：
 *   _t  → getPlatformKind（已接线：src/env/platformInfo.getPlatformKind）
 *   $I  → lodash.omitBy（已接线：src/vendor/lodash 默认导出）
 *   ff  → shellQuoteJoin（已接线：src/env/envDsl.shellQuoteJoin）
 *   wo  → upToFirst（bundle 5855-5858，通用帮手模块所有物；本文件本地注入实现）
 */

import * as path from "path";

import lodash from "../vendor/lodash";
import { shellQuoteJoin } from "../env/envDsl";
import { getPlatformKind } from "../env/platformInfo";

/* ------------------------------------------------------------------ */
/* 实验 flag 读取锁存器（bundle 24425-24442，模块 `ls`）                */
/* ------------------------------------------------------------------ */

/** 实验 flag 门控值的形状（读取端为跨批次 feature-flag 模块，经注入装配）。 */
export interface FeatureFlagGate {
  value: boolean;
  source: string;
  defaultHost?: boolean;
}

/** flag 读取器签名：入参 (flag 名, 兜底值)，返回门控值或 undefined（undefined 走兜底）。 */
export type FeatureFlagReader = (flag: string, fallback: boolean) => FeatureFlagGate | undefined;

/**
 * xHt → normalizeGateValue：payload 来源且 defaultHost 的门控值与兜底相反时采纳门控值，
 * 否则维持兜底。gate 为 undefined 时会抛 TypeError，由 read 的 try/catch 落回兜底。
 */
function normalizeGateValue(gate: FeatureFlagGate, fallback: boolean): boolean {
  return gate.value === !fallback && gate.source === "payload" && gate.defaultHost ? !fallback : fallback;
}

/** S5 → FlagGateLatcher：git 配置读取的 flag 锁存器（register 注入读取端，read 走净化兜底）。 */
export class FlagGateLatcher {
  reader: FeatureFlagReader | null = null;

  /** register：登记读取端，返回上一个读取端。 */
  register(reader: FeatureFlagReader): FeatureFlagReader | null {
    const previous = this.reader;
    this.reader = reader;
    return previous;
  }

  /** read：经锁存的读取端读 flag；无读取端或读取失败时返回兜底值。 */
  read(flag: string, fallback: boolean): boolean {
    const reader = this.reader;
    if (!reader) return fallback;
    try {
      return normalizeGateValue(reader(flag, fallback)!, fallback);
    } catch {
      return fallback;
    }
  }
}

/* ------------------------------------------------------------------ */
/* 净化常量（bundle 24514-24536，模块 `ls` init）                       */
/* ------------------------------------------------------------------ */

/** ki → SAFE_GIT_BASE_ARGS：安全 git 调用的基础 -c 注入（hooks 指向 /dev/null、禁 fsmonitor）。 */
export const SAFE_GIT_BASE_ARGS: readonly string[] = Object.freeze([
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "core.fsmonitor=",
]);

/** Ub → GIT_IGNORE_SUBMODULES_ARG（status 用的子模块脏标记参数，跨批次消费）。 */
export const GIT_IGNORE_SUBMODULES_ARG = "--ignore-submodules=dirty";

/** BI → GIT_NO_OPTIONAL_LOCKS_ARG（避免 git 持锁，跨批次消费）。 */
export const GIT_NO_OPTIONAL_LOCKS_ARG = "--no-optional-locks";

/** C2r → GIT_STATUS_ARGS：安全 status 调用参数（跨批次消费）。 */
export const GIT_STATUS_ARGS: readonly string[] = Object.freeze([
  "--no-optional-locks",
  "status",
  "--porcelain",
  "--untracked-files=normal",
  "--ignore-submodules=dirty",
]);

/** E5 → GIT_LFS_SKIP_SMUDGE_ENV：禁 LFS smudge。 */
export const GIT_LFS_SKIP_SMUDGE_ENV: Readonly<Record<string, string>> = Object.freeze({ GIT_LFS_SKIP_SMUDGE: "1" });

/** _ve → GIT_PROBE_CONFIG_PARAMS：探测性 git 配置（禁 remote alias、bundleURI、autocorrect）。 */
export const GIT_PROBE_CONFIG_PARAMS: string[] = [
  "'alias.remote-none=version'",
  "'alias.remote-none.command=version'",
  "'alias.remote-/.command=version'",
  "'fetch.bundleURI='",
  "'help.autocorrect=0'",
];

/** yve → GIT_DISABLING_CONFIG_PARAMS_JOINED：上述参数的空格拼接形态（可被调用方预置值覆盖）。 */
export const GIT_DISABLING_CONFIG_PARAMS_JOINED = GIT_PROBE_CONFIG_PARAMS.join(" ");

/** AHt → SAFE_GIT_ENV_BASE：安全 git env 基础集。 */
export const SAFE_GIT_ENV_BASE: Readonly<Record<string, string>> = Object.freeze({
  GIT_ALLOW_PROTOCOL: "/",
  GIT_CONFIG_PARAMETERS: GIT_DISABLING_CONFIG_PARAMS_JOINED,
  GIT_NO_LAZY_FETCH: "1",
  GIT_NO_REPLACE_OBJECTS: "1",
  GIT_TERMINAL_PROMPT: "0",
  ...GIT_LFS_SKIP_SMUDGE_ENV,
});

/** THt → C_LOCALE_ENV：locale 钉死为 C（用户未显式要求本地化时）。 */
export const C_LOCALE_ENV: Readonly<Record<string, string>> = Object.freeze({ LC_ALL: "C", LANGUAGE: "C" });

/** kHt → GIT_SSH_DISABLED_ENV：GIT_ALLOW_PROTOCOL 未放行 ssh 时禁用 GIT_SSH_COMMAND。 */
export const GIT_SSH_DISABLED_ENV: Readonly<Record<string, string>> = Object.freeze({ GIT_SSH_COMMAND: "false" });

/** x2r → RESTRICTED_GIT_BASE_ARGS：受限调用的参数集（额外禁 bare 仓库与 file 协议）。 */
export const RESTRICTED_GIT_BASE_ARGS: readonly string[] = Object.freeze([
  ...SAFE_GIT_BASE_ARGS,
  "-c",
  "safe.bareRepository=explicit",
  "-c",
  "protocol.file.allow=never",
]);

/** v5 → GIT_LOCATION_ENV_KEYS：定位仓库位置的 GIT_* 键（隔离集的第一段）。 */
export const GIT_LOCATION_ENV_KEYS: string[] = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
  "GIT_CEILING_DIRECTORIES",
  "GIT_DISCOVERY_ACROSS_FILESYSTEM",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_SHALLOW_FILE",
  "GIT_NAMESPACE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_REFERENCE_BACKEND",
];

/** bve → GIT_ISOLATED_ENV_KEYS：完整隔离键集（位置键 + 配置注入键）。 */
export const GIT_ISOLATED_ENV_KEYS: string[] = [
  ...GIT_LOCATION_ENV_KEYS,
  "GIT_CONFIG_COUNT",
  "GIT_CONFIG_PARAMETERS",
  "GIT_CONFIG_GLOBAL",
  "GIT_CONFIG_SYSTEM",
  "GIT_CONFIG",
];

/** RHt → GIT_CONFIG_KV_PATTERN：GIT_CONFIG_KEY_n / GIT_CONFIG_VALUE_n 形态。 */
const GIT_CONFIG_KV_PATTERN = /^GIT_CONFIG_(KEY|VALUE)_\d+$/;

/** OHt → GIT_CONFIG_KV_PATTERN_CI：同上但大小写不敏感（Windows env 大小写折叠）。 */
const GIT_CONFIG_KV_PATTERN_CI = new RegExp(GIT_CONFIG_KV_PATTERN.source, "i");

/** PHt → GIT_ISOLATED_ENV_KEY_SET：隔离键集合（大小写不敏感比较用）。 */
const GIT_ISOLATED_ENV_KEY_SET = new Set(GIT_ISOLATED_ENV_KEYS);

/** IHt → RESTRICTED_ENV_PRESERVED_KEYS：受限 env 中允许从宿主透传的键。 */
const RESTRICTED_ENV_PRESERVED_KEYS = ["GIT_LFS_SKIP_SMUDGE", "GIT_NO_LAZY_FETCH"];

/* ------------------------------------------------------------------ */
/* 安全 env 构造（bundle 24444-24492）                                  */
/* ------------------------------------------------------------------ */

/** buildIsolatedGitEnv 的 repository 覆盖项：gitDir/commonDir 必有，workTree 为 null 表示无工作树。 */
export interface GitRepositoryInfo {
  gitDir: string;
  commonDir: string;
  workTree: string | null;
}

export interface SafeGitEnvOptions {
  /** 为 true 时不钉死 LC_ALL/LANGUAGE（保留宿主 locale）。 */
  userLocale?: boolean;
  base?: Record<string, string | undefined>;
  repository?: GitRepositoryInfo;
}

/**
 * yr → buildSafeGitEnv：安全 git env。
 * GIT_ALLOW_PROTOCOL 显式含 "ssh" 时不注入 GIT_SSH_COMMAND="false"；
 * 未要求 userLocale 时钉死 C locale；最后对 PATH 做绝对路径净化。
 */
export function buildSafeGitEnv(
  env: Record<string, string | undefined> | undefined,
  options: SafeGitEnvOptions = {},
): Record<string, string | undefined> {
  const sshAllowed = env?.GIT_ALLOW_PROTOCOL?.split(":").includes("ssh") ?? false;
  return sanitizePathEnvVars(
    buildIsolatedGitEnv(
      {
        ...SAFE_GIT_ENV_BASE,
        ...(options.userLocale !== true && C_LOCALE_ENV),
        ...(!sshAllowed && GIT_SSH_DISABLED_ENV),
      },
      env,
      options,
    ),
  );
}

/**
 * w5 → buildRestrictedGitEnv：受限 git env。
 * 仅注入 GIT_NO_REPLACE_OBJECTS，随后把白名单外、宿主也不存在的受限键显式置 undefined。
 */
export function buildRestrictedGitEnv(
  env: Record<string, string | undefined> | undefined,
  options: Omit<SafeGitEnvOptions, "userLocale"> = {},
): Record<string, string | undefined> {
  const isolated = buildIsolatedGitEnv({ GIT_NO_REPLACE_OBJECTS: "1" }, env, options);
  for (const key of RESTRICTED_ENV_PRESERVED_KEYS) if (!(key in isolated)) isolated[key] = undefined;
  return isolated;
}

/**
 * Sve → buildIsolatedGitEnv：合并 overrides + repository 覆盖 + 调用方 env，
 * 再把宿主 env 中的 GIT_* 位置/配置键（大小写不敏感、含 GIT_CONFIG_KEY/VALUE_n）显式抹除。
 */
function buildIsolatedGitEnv(
  overrides: Record<string, string | undefined>,
  env: Record<string, string | undefined> | undefined,
  { base = process.env, repository }: SafeGitEnvOptions,
): Record<string, string | undefined> {
  const merged = mergeGitConfigParameters({
    ...overrides,
    ...(repository !== undefined && { GIT_DIR: repository.gitDir, GIT_COMMON_DIR: repository.commonDir }),
    ...(repository !== undefined &&
      (repository.workTree !== null
        ? { GIT_WORK_TREE: repository.workTree }
        : { GIT_IMPLICIT_WORK_TREE: "0" })),
    ...env,
  });
  const cleared: Record<string, string | undefined> = {};
  for (const key of GIT_ISOLATED_ENV_KEYS) cleared[key] = undefined;
  const overrideKeys = new Set(Object.keys(merged).map((key) => key.toUpperCase()));
  for (const key of Object.keys(base)) {
    const upper = key.toUpperCase();
    if (GIT_ISOLATED_ENV_KEY_SET.has(upper) || GIT_CONFIG_KV_PATTERN_CI.test(key) || (overrideKeys.has(upper) && !(key in merged)))
      cleared[key] = undefined;
  }
  return { ...base, ...cleared, ...merged };
}

/**
 * DHt → mergeGitConfigParameters：GIT_ALLOW_PROTOCOL 存在时校验传输名（仅字母数字与 "-"），
 * 并把防注入配置追加进 GIT_CONFIG_PARAMETERS（保留调用方已有串，除非它等于默认禁用串或为空）。
 */
function mergeGitConfigParameters(env: Record<string, string | undefined>): Record<string, string | undefined> {
  const allowProtocol = env.GIT_ALLOW_PROTOCOL;
  if (allowProtocol === undefined) return { ...env };
  const transports = allowProtocol.split(":").filter((transport) => transport !== "/");
  if (transports.find((transport) => !/^[A-Za-z0-9-]*$/.test(transport)) !== undefined)
    throw Error('GIT_ALLOW_PROTOCOL may list only transport names made of letters, digits and "-"');
  const params = [
    ...new Set([
      ...GIT_PROBE_CONFIG_PARAMS,
      ...transports.flatMap((transport) => [`'alias.remote-${transport}=version'`, `'alias.remote-${transport}.command=version'`]),
    ]),
  ];
  const existing = env.GIT_CONFIG_PARAMETERS;
  return {
    ...env,
    GIT_CONFIG_PARAMETERS: [
      ...(existing === undefined || existing === "" || existing === GIT_DISABLING_CONFIG_PARAMS_JOINED ? [] : [existing]),
      ...params,
    ].join(" "),
  };
}

/**
 * LHt → sanitizePathEnvVars：PATH（win32 下大小写不敏感）只保留绝对路径段；
 * 全部滤空时回退到 "\\.\nul"（win32）或 "/dev/null"（其余平台）；win32 额外剔除引号。
 */
function sanitizePathEnvVars(env: Record<string, string | undefined>): Record<string, string | undefined> {
  const isWindows = process.platform === "win32";
  const delimiter = isWindows ? ";" : ":";
  const stripQuotes = (segment: string) => (isWindows ? segment.replaceAll('"', "") : segment);
  const isAbsoluteSegment = isWindows
    ? (segment: string) => /^(?:[A-Za-z]:[\\/]|[\\/]{2})/.test(segment)
    : (segment: string) => segment.startsWith("/");
  const filterPath = (value: string | undefined) => {
    if (value === undefined) return;
    const entries = value
      .split(delimiter)
      .map(stripQuotes)
      .filter((segment) => segment !== "" && isAbsoluteSegment(segment));
    return entries.length > 0 ? entries.join(delimiter) : isWindows ? "\\\\.\\nul" : "/dev/null";
  };
  const pathKeys = Object.keys(env).filter((key) => (isWindows ? key.toUpperCase() === "PATH" : key === "PATH"));
  return { ...env, ...Object.fromEntries(pathKeys.map((key) => [key, filterPath(env[key])])) };
}

/* ------------------------------------------------------------------ */
/* 安全调用注入（bundle 24538-24716，模块 `$b`）                        */
/* ------------------------------------------------------------------ */

/** C5 → GIT_ALTERNATE_REFS_COMMAND_SCRIPT：把 alternate refs 指向本仓库 for-each-ref 的 shell 片段。 */
export const GIT_ALTERNATE_REFS_COMMAND_SCRIPT = `f() { git --git-dir="$1" for-each-ref --format='%(objectname)'; }; f`;

// [还原省略] Eve → noopModuleInit（bundle 24540，`() => {}`）：模块 init 占位空函数，无行为。

/** Cve → getGitDevNullPath：git 配置里可用的空设备路径。 */
export function getGitDevNullPath(): string {
  return getPlatformKind() === "windows" ? "\\\\.\\NUL" : "/dev/null";
}

/** HHt → cozyParasolLatch：tengu_cozy_parasol 实验 flag 的锁存器（读取端由 feature-flag 批次 register）。 */
const cozyParasolLatch = new FlagGateLatcher();

/** BHt → COZY_PARASOL_FLAG。 */
export const COZY_PARASOL_FLAG = "tengu_cozy_parasol";

/** jHt → readCozyParasolFlag：读取实验 flag（无读取端时兜底 true）。 */
export function readCozyParasolFlag(): boolean {
  return cozyParasolLatch.read(COZY_PARASOL_FLAG, true);
}

/** 测试/装配入口：把 flag 读取端接入锁存器（对应 bundle 中 feature-flag 模块的 register 调用）。 */
export function registerCozyParasolReader(reader: FeatureFlagReader): FeatureFlagReader | null {
  return cozyParasolLatch.register(reader);
}

/** jI → ALTERNATE_REFS_CONFIG_ARGS：alternateRefsCommand 的 -c 注入形态（跨批次消费）。 */
export const ALTERNATE_REFS_CONFIG_ARGS: string[] = ["-c", `core.alternateRefsCommand=${GIT_ALTERNATE_REFS_COMMAND_SCRIPT}`];

/** NHt → LOG_FORMAT_CONFIG_PAIRS。 */
const LOG_FORMAT_CONFIG_PAIRS: Array<[string, string]> = [
  ["log.showSignature", "false"],
  ["format.pretty", "medium"],
];

/** MHt → GC_MAINTENANCE_CONFIG_PAIRS。 */
const GC_MAINTENANCE_CONFIG_PAIRS: Array<[string, string]> = [
  ["gc.auto", "0"],
  ["maintenance.auto", "false"],
];

/** UHt → DIFF_AUTOREFRESH_CONFIG_PAIR。 */
const DIFF_AUTOREFRESH_CONFIG_PAIR: Array<[string, string]> = [["diff.autoRefreshIndex", "false"]];

/** FHt → CORE_HOOKS_PATH_DEV_NULL_PATTERN：用户 -c 里指向空设备的 hooksPath（会被重写为规范化形态）。 */
const CORE_HOOKS_PATH_DEV_NULL_PATTERN = /^core\.hooksPath=(?:\/dev\/null|\\\\\.\\nul)$/i;

/** $Ht → GIT_HOOK_NAMES：git 全量 hook 名（原 bundle 顺序逐字保留）。 */
const GIT_HOOK_NAMES = [
  "applypatch-msg",
  "pre-applypatch",
  "post-applypatch",
  "pre-commit",
  "pre-merge-commit",
  "prepare-commit-msg",
  "commit-msg",
  "post-commit",
  "pre-rebase",
  "post-checkout",
  "post-merge",
  "pre-push",
  "pre-receive",
  "update",
  "proc-receive",
  "post-receive",
  "post-update",
  "reference-transaction",
  "push-to-checkout",
  "pre-auto-gc",
  "post-rewrite",
  "sendemail-validate",
  "fsmonitor-watchman",
  "p4-changelist",
  "p4-prepare-changelist",
  "p4-post-changelist",
  "p4-pre-submit",
  "post-index-change",
];

/** xve → HOOK_DISABLED_CONFIG_PAIRS：逐 hook 注入 hook.<name>.enabled=false。 */
const HOOK_DISABLED_CONFIG_PAIRS: Array<[string, string]> = GIT_HOOK_NAMES.map((name) => [`hook.${name}.enabled`, "false"]);

/**
 * vve → buildSafeGitConfigPairs：安全 git 调用注入的配置对全集。
 * tengu_cozy_parasol 开启时额外注入 core.alternateRefsCommand（指向本仓库 for-each-ref）。
 */
export function buildSafeGitConfigPairs(): Array<[string, string]> {
  return [
    ["core.fsmonitor", ""],
    ["core.hooksPath", getGitDevNullPath()],
    ["core.askPass", ""],
    ["protocol.ext.allow", "never"],
    ...(readCozyParasolFlag() ? [["core.alternateRefsCommand", GIT_ALTERNATE_REFS_COMMAND_SCRIPT] as [string, string]] : []),
    ["submodule.recurse", "false"],
    ...LOG_FORMAT_CONFIG_PAIRS,
    ...GC_MAINTENANCE_CONFIG_PAIRS,
    ...DIFF_AUTOREFRESH_CONFIG_PAIR,
    ...HOOK_DISABLED_CONFIG_PAIRS,
  ];
}

/** GHt → SAFE_GIT_ENV_SKELETON：-c 注入之外的 env 兜底键（调用方 env 缺失时补上）。 */
const SAFE_GIT_ENV_SKELETON: Record<string, string> = {
  GIT_NO_LAZY_FETCH: "1",
  GIT_NO_REPLACE_OBJECTS: "1",
  GIT_TERMINAL_PROMPT: "0",
  ...GIT_LFS_SKIP_SMUDGE_ENV,
};

/**
 * WHt → filterSafeGitEnv：骨架键里，调用方 env 已有的保留；
 * GIT_TERMINAL_PROMPT 在 allowGitTerminalPrompt 时保留；其余置 undefined（omitBy 摘除后并入 env）。
 */
function filterSafeGitEnv(
  env: Record<string, string | undefined>,
  { allowGitTerminalPrompt = false } = {},
): Record<string, string | undefined> {
  return lodash.omitBy(
    SAFE_GIT_ENV_SKELETON,
    (_value, key) => !(allowGitTerminalPrompt && key === "GIT_TERMINAL_PROMPT") && !hasEnvKey(env, key),
  ) as unknown as Record<string, string | undefined>;
}

/** KHt → OPTION_WITH_VALUE_ARGS：消耗下一个参数的 git 全局选项（其后的 -c 不属于位置参数）。 */
const OPTION_WITH_VALUE_ARGS = new Set([
  "-C",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--super-prefix",
  "--config-env",
  "--attr-source",
  "--exec-path",
]);

/** zHt → REPO_HOOK_CONFIG_KEYS：allowRepoGitHooks 时从注入集中剔除的键。 */
const REPO_HOOK_CONFIG_KEYS = new Set([
  "core.hooksPath",
  "core.askPass",
  "submodule.recurse",
  ...HOOK_DISABLED_CONFIG_PAIRS.map(([key]) => key),
]);

export interface SafeGitInvocation {
  args: string[];
  env: Record<string, string | undefined>;
}

export interface SafeGitInvocationOptions {
  allowRepoGitHooks?: boolean;
  allowGitTerminalPrompt?: boolean;
}

/**
 * zI → buildSafeGitInvocation：把 git 调用改写为安全形态。
 * 仅对名为 git(.exe/.cmd/.bat/.com) 的可执行生效（否则返回 null，表示非 git 调用不注入）；
 * -c 注入对已被用户 -c 显式覆盖的键让位；用户 -c 里的 hooksPath 重写为规范化空设备；
 * env 并入骨架兜底、GIT_CONFIG_COUNT 注入与 GIT_PROXY_COMMAND=""。
 */
export function buildSafeGitInvocation(
  file: string,
  args: readonly string[],
  env: Record<string, string | undefined>,
  configCount: string | undefined = env.GIT_CONFIG_COUNT,
  { allowRepoGitHooks = false, allowGitTerminalPrompt = false }: SafeGitInvocationOptions = {},
): SafeGitInvocation | null {
  const basename = path.basename(file).toLowerCase();
  if (!/^git(\.exe|\.cmd|\.bat|\.com)?$/.test(basename)) return null;
  const configPairs = allowRepoGitHooks
    ? buildSafeGitConfigPairs().filter(([key]) => !REPO_HOOK_CONFIG_KEYS.has(key))
    : buildSafeGitConfigPairs();
  const userConfigValues = findConfigValuePositions(args).map((index) => args[index]);
  return {
    args: configPairs
      .filter(([key]) => !userConfigValues.some((value) => value.startsWith(`${key}=`)))
      .flatMap(([key, value]) => ["-c", `${key}=${value}`])
      .concat(rewriteHooksPathArgs(args)),
    env: {
      ...env,
      ...filterSafeGitEnv(env, { allowGitTerminalPrompt }),
      ...appendGitConfigEntries(configCount, configPairs, env),
      GIT_PROXY_COMMAND: env.GIT_PROXY_COMMAND ?? "",
    },
  };
}

/**
 * Ave → findConfigValuePositions：扫描参数里的 `-c <key>=<value>`，返回 value 的下标。
 * 跳过消耗下个参数的全局选项；遇到非 "-" 开头的位置参数即止。
 */
function findConfigValuePositions(args: readonly string[]): number[] {
  const positions: number[] = [];
  let index = 0;
  while (index < args.length) {
    const arg = args[index];
    if (arg === "-c" && index + 1 < args.length) {
      positions.push(index + 1);
      index += 2;
    } else if (OPTION_WITH_VALUE_ARGS.has(arg) && index + 1 < args.length) {
      index += 2;
    } else if (arg.startsWith("-")) {
      index += 1;
    } else {
      break;
    }
  }
  return positions;
}

/** qHt → rewriteHooksPathArgs：把用户 -c 中的 core.hooksPath（空设备形态）重写为规范化空设备。 */
function rewriteHooksPathArgs(args: readonly string[]): string[] {
  const copy = [...args];
  for (const index of findConfigValuePositions(copy))
    if (CORE_HOOKS_PATH_DEV_NULL_PATTERN.test(copy[index])) copy[index] = `core.hooksPath=${getGitDevNullPath()}`;
  return copy;
}

/** HI → CREDENTIAL_ENV_OVERRIDES：凭据相关的 env 规范化覆写。 */
const CREDENTIAL_ENV_OVERRIDES: Record<string, string> = {
  GIT_TERMINAL_PROMPT: "0",
  GIT_ASKPASS: "",
  GCM_INTERACTIVE: "never",
};

/**
 * GI → buildCredentialSafeEnv：凭据安全的通用 env（也用于非 git 程序）。
 * 大小写不同的同名键被抹除（让位给规范键名覆写），再注入 GIT_CONFIG_COUNT 计数的 credential.interactive=false。
 */
export function buildCredentialSafeEnv(
  base: Record<string, string | undefined> = process.env,
): Record<string, string | undefined> {
  return {
    ...base,
    ...unsetMatchingEnv(base, (upper, key) => Object.hasOwn(CREDENTIAL_ENV_OVERRIDES, upper) && upper !== key),
    ...CREDENTIAL_ENV_OVERRIDES,
    ...appendGitConfigEntries(getEnvCaseInsensitive(base, "GIT_CONFIG_COUNT"), [["credential.interactive", "false"]], base),
  };
}

/** A5 → unsetMatchingEnv：谓词命中的键显式置 undefined（并入 env 后即抹除）。 */
function unsetMatchingEnv(
  env: Record<string, string | undefined>,
  predicate: (upperKey: string, originalKey: string) => boolean,
): Record<string, string | undefined> {
  const cleared: Record<string, string | undefined> = {};
  for (const key of Object.keys(env)) if (predicate(key.toUpperCase(), key)) cleared[key] = undefined;
  return cleared;
}

/** cx → getEnvCaseInsensitive：取 env 值；win32 下缺失时做大小写不敏感补查。 */
function getEnvCaseInsensitive(env: Record<string, string | undefined>, key: string): string | undefined {
  if (env[key] !== undefined || getPlatformKind() !== "windows") return env[key];
  for (const [entryKey, value] of Object.entries(env)) if (entryKey.toUpperCase() === key && value !== undefined) return value;
  return undefined;
}

/** VHt → hasEnvKey：env 是否含键；win32 下做大小写不敏感补查。 */
function hasEnvKey(env: Record<string, string | undefined>, key: string): boolean {
  if (Object.hasOwn(env, key)) return true;
  return getPlatformKind() === "windows" && Object.keys(env).some((entryKey) => entryKey.toUpperCase() === key);
}

/**
 * Tve → appendGitConfigEntries：以现有 GIT_CONFIG_COUNT（非正整数按 0 计）为基，
 * 注入 entries 并更新计数；宿主 env 里大小写不同、会被计数/键名覆盖的旧键抹除。
 */
function appendGitConfigEntries(
  configCount: string | number | undefined,
  entries: ReadonlyArray<readonly [string, string]>,
  env: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  const parsed = Number(configCount);
  const baseIndex = Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
  const additions: Record<string, string> = { GIT_CONFIG_COUNT: String(baseIndex + entries.length) };
  entries.forEach(([key, value], index) => {
    additions[`GIT_CONFIG_KEY_${baseIndex + index}`] = key;
    additions[`GIT_CONFIG_VALUE_${baseIndex + index}`] = value;
  });
  const additionKeys = new Set(Object.keys(additions));
  return { ...unsetMatchingEnv(env, (upper, original) => additionKeys.has(upper) && !additionKeys.has(original)), ...additions };
}

/* ------------------------------------------------------------------ */
/* GIT_SSH_COMMAND 净化（bundle 24657-24716）                           */
/* ------------------------------------------------------------------ */

/** YHt → SSH_STRICT_HOST_KEY_FLAGS：openssh 变体的严格 flag 组。 */
const SSH_STRICT_HOST_KEY_FLAGS = "-o BatchMode=yes -o StrictHostKeyChecking=yes";

/** ZHt → SSH_BATCH_MODE_FLAG：openssh 变体的宽松 flag 组。 */
const SSH_BATCH_MODE_FLAG = "-o BatchMode=yes";

/** kve → PLINK_BATCH_FLAG：plink/putty 变体的 flag。 */
const PLINK_BATCH_FLAG = "-batch";

/** XHt → getSshVariantFlags：变体 + 严格度 → 追加 flag（"other" 无 flag）。 */
function getSshVariantFlags(variant: "ssh" | "plink" | "other", strictHostKeys: boolean): string | undefined {
  switch (variant) {
    case "ssh":
      return strictHostKeys ? SSH_STRICT_HOST_KEY_FLAGS : SSH_BATCH_MODE_FLAG;
    case "plink":
      return PLINK_BATCH_FLAG;
    case "other":
      return;
  }
}

/** JHt → setSshCommandEnv：抹除 GIT_SSH/GIT_SSH_COMMAND（含大小写变体）后写入新 GIT_SSH_COMMAND。 */
function setSshCommandEnv(
  env: Record<string, string | undefined>,
  command: string,
): Record<string, string | undefined> {
  return {
    ...env,
    ...unsetMatchingEnv(env, (upper) => upper === "GIT_SSH_COMMAND" || upper === "GIT_SSH"),
    GIT_SSH: undefined,
    GIT_SSH_COMMAND: command,
  };
}

export interface SanitizedSshCommand {
  command: string;
  env: Record<string, string | undefined>;
}

export interface SanitizeSshCommandOptions {
  strictHostKeys?: boolean;
}

/**
 * wve → sanitizeSshCommand：给选中的 ssh 命令追加安全 flag 并回写 env。
 * 变体无 flag（other）或 plink 已带 -batch 时原样返回；否则把 flag 拼到命令尾部并重写 env。
 */
export function sanitizeSshCommand(
  env: Record<string, string | undefined>,
  configSshCommand: string | undefined,
  { strictHostKeys = true }: SanitizeSshCommandOptions = {},
): SanitizedSshCommand {
  const { chosen, named } = chooseSshCommand(env, configSshCommand);
  const flags = getSshVariantFlags(named === undefined ? "ssh" : detectSshVariant(env, named), strictHostKeys);
  if (flags === undefined || (flags === PLINK_BATCH_FLAG && hasPlinkBatchFlag(chosen))) return { command: chosen, env };
  const updated = `${chosen} ${flags}`;
  return { command: updated, env: setSshCommandEnv(env, updated) };
}

/** QHt → chooseSshCommand：优先 env 的 GIT_SSH_COMMAND，其次传入的 git config 值，最后 GIT_SSH 或裸 "ssh"。 */
function chooseSshCommand(
  env: Record<string, string | undefined>,
  configSshCommand: string | undefined,
): { chosen: string; named: string | undefined } {
  const configValue = nonEmptyOrUndefined(getEnvCaseInsensitive(env, "GIT_SSH_COMMAND")) ?? nonEmptyOrUndefined(configSshCommand);
  const sshValue = nonEmptyOrUndefined(getEnvCaseInsensitive(env, "GIT_SSH"));
  return {
    chosen: configValue ?? shellQuoteJoin([sshValue ?? "ssh"]),
    named: configValue !== undefined ? firstCommandToken(configValue) : sshValue,
  };
}

// [注入点] wo → upToFirst（bundle 5855-5858，通用帮手模块所有物，TODO(接线)）：
// 返回首个分隔符之前的子串；无分隔符时原样返回。本地注入实现，语义与原 bundle 一致。
function upToFirst(text: string, separator: string): string {
  const index = text.indexOf(separator);
  return index === -1 ? text : text.slice(0, index);
}

/**
 * Rve → sanitizeSshEnvForWindows：win32 下的 GIT_SSH_COMMAND 净化（宽松模式，不校验 host key）。
 * env 已有 GIT_SSH_COMMAND 且非空 → 直接净化；否则经 runGit 读 core.sshCommand（NUL 分隔）后净化。
 * 空 config 值视为无配置（env 原样返回）。
 */
export async function sanitizeSshEnvForWindows(
  env: Record<string, string | undefined>,
  runGit: (args: string[]) => Promise<{ exitCode: number | null; stdout: string }>,
): Promise<Record<string, string | undefined>> {
  if (getPlatformKind() !== "windows") return env;
  const envSshCommand = getEnvCaseInsensitive(env, "GIT_SSH_COMMAND");
  if (envSshCommand !== undefined) return envSshCommand.trim() === "" ? env : sanitizeSshCommand(env, undefined, { strictHostKeys: false }).env;
  const result = await runGit(["config", "--null", "--get", "core.sshCommand"]);
  const configValue =
    result.exitCode === 0 && result.stdout.includes("\x00") ? upToFirst(result.stdout, "\x00") : undefined;
  if (configValue?.trim() === "") return env;
  return sanitizeSshCommand(env, configValue, { strictHostKeys: false }).env;
}

/** x5 → nonEmptyOrUndefined：非空白串才有效。 */
function nonEmptyOrUndefined(value: string | undefined): string | undefined {
  return value !== undefined && value.trim() !== "" ? value : undefined;
}

/** ejt → detectSshVariant：先看 GIT_SSH_VARIANT 显式值，再按可执行名识别（ssh/plink，其余归 other）。 */
function detectSshVariant(env: Record<string, string | undefined>, command: string): "ssh" | "plink" | "other" {
  const explicit = getEnvCaseInsensitive(env, "GIT_SSH_VARIANT");
  if (explicit !== undefined && explicit !== "auto")
    return explicit === "plink" ? "plink" : ["putty", "tortoiseplink", "simple"].includes(explicit) ? "other" : "ssh";
  const basenameKind = sshExecutableBasename(command);
  return basenameKind === "ssh" || basenameKind === "plink" ? basenameKind : "other";
}

/** tjt → sshExecutableBasename：把命令（可能带引号/反斜杠路径）归一到小写无 .exe 后缀的可执行名。 */
function sshExecutableBasename(command: string): string {
  return path
    .basename(command.trim().replace(/\\/g, "/"))
    .toLowerCase()
    .replace(/\.exe$/, "");
}

/** njt → hasPlinkBatchFlag：首个 token 之外是否已带独立的 -batch。 */
function hasPlinkBatchFlag(command: string): boolean {
  const firstToken = command.trim().match(/^(?:"[^"]*"|'[^']*'|\S+)/)?.[0] ?? "";
  return /(?:^|\s)-batch(?:\s|$)/.test(command.trim().slice(firstToken.length));
}

/** rjt → firstCommandToken：取命令的首个 token（支持成对引号）。 */
function firstCommandToken(command: string): string {
  const match = command.trim().match(/^(?:"([^"]*)"|'([^']*)'|(\S+))/);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? "";
}

/* ------------------------------------------------------------------ */
/* 邻接常量（bundle 24718-24745，跨批次消费）                            */
/* ------------------------------------------------------------------ */

/** Fb → GIT_UPLOAD_PACK_ARG。 */
export const GIT_UPLOAD_PACK_ARG = "--upload-pack=git-upload-pack";

/** 供 execGit.ts 等同模块批次复用的注入对集合（与 buildSafeGitConfigPairs 无关的静态常量）。 */
export { LOG_FORMAT_CONFIG_PAIRS, GC_MAINTENANCE_CONFIG_PAIRS, DIFF_AUTOREFRESH_CONFIG_PAIR };
