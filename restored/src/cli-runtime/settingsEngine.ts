/**
 * 内嵌 CLI bundle —— 设置引擎核心（深比较 / 受管文档链接 / 受管文件保护账本 /
 * repo 计费层级冻结 / 设置管理器状态机 / 本地存储探针 / 单例 memo）。
 *
 * 来源：vendor/bundle.pretty.js 66973-67395
 *   - 66973-66981  mo 类尾部（constructor 赋值 + of()）——已按任务归属还原于
 *     ./runtimeBasics.ts（PerKeyLazyContainer），本文件经 import 复用，不重复还原
 *   - 66982-67020  TIe / zA / w7t / C7t / kIe  深比较原语
 *   - 67021-67040  w1e   受管文档链接遍历缓存
 *   - 67041-67052  x7t   受管文件属主/写权限判定（POSIX 位运算）
 *   - 67053-67067  C1e   受管文件保护账本
 *   - 67068-67080  A7t   hooked-merge 状态初始工厂
 *   - 67081-67150  x1e   repo 计费层级冻结（engage/release/abandon/linger）
 *   - 67151-67168  sq / RIe / T7t  层级条目归一化与差异键收集
 *   - 67169-67365  t7    设置管理器状态机（mergedSettings/perSource/policy/
 *                        repoTierFreeze/hookedMerge/epoch …）
 *   - 67366-67391  A1e   本地存储探针（root 属主 uid / realHomeDir 记忆化）
 *   - 67392        k7t   per-host 设置管理器 memo 单例
 *   - 67393-67395  aq    忽略 fileOwner 的已解析文件比较（位于任务描述给定的
 *                        设置段/工具线段边界 67392 上，按语义归入本文件）
 *
 * 原始压缩符号 → 新命名对照表：
 *   TIe（@66982-66984）→ isDeepEqualCandidate（typeof "object" && 非 null）
 *   zA（@66985-66987）→ deepEqualSettings（= w7t(a, b, Object.entries, true)）
 *   w7t（@66988-67012）→ deepEqualWalk（栈式成对下推比较；Map 记忆化已访问对；
 *       cycleTolerant=true 时同对可重复入栈，=false 时直接判不等）
 *   C7t（@67013-67016）→ sameContainerKind（数组对数组须等长；否则须均为普通对象）
 *   kIe（@67017-67020）→ isPlainObjectValue（原型为 Object.prototype 或 null）
 *   w1e（@67021-67040）→ CliManagedDocumentLinks（walked/folderIsLink 两 Map +
 *       managedMcp 单值；noteWalked 惰性 thunk；all() 拼接非空值）
 *   x7t（@67041-67052）→ checkManagedFileOwnership（euid===0 → true；uid 命中或
 *       0o2 其他位写 → true；无 0o20 组写位 → false；组写且 gid 未知 → undefined）
 *   C1e（@67053-67067）→ CliManagedFileProtections（documents/folderOwners/
 *       siblingRecords 三账本 + setsOrgPin 旗标；账本键为文件/目录路径字符串）
 *   A7t（@67068-67080）→ createHookedMergeState（answers/computed/pass/queuedFor/
 *       isAnnouncing/askedOf/askedAbout/visited/unsettled）
 *   x1e（@67081-67150）→ CliRepoTierFreeze（holders 引用计数；tiers 当前层级表；
 *       baseline 参与对比基线；lingering 惰性刷新 thunk）
 *   sq（@67151-67153）→ emptyObjectToNull（空对象 → null）
 *   RIe（@67154-67161）→ normalizeTierEntryForCompare（settings/unfiltered 经 sq，
 *       legacy 仅在 !== void 0 时归一化）
 *   T7t（@67162-67168）→ collectDifferingTierKeys（baseline 键 ∪ current 新增键，
 *       深比较归一化后不相等者）
 *   t7（@67169-67365）→ CliSettingsManager（设置管理器状态机本体）
 *   A1e（@67366-67391）→ CliLocalStoreProbes（canonicalRootOwnerUids 按 root 记忆化、
 *       realHomeDir 归一化记忆化）
 *   k7t（@67392）→ cliSettingsManagerMemo（new mo(() => new t7())；bundle 唯一消费点
 *       @94884 `k7t.of(E_().host)`，E_ 为宿主提供器、归其他批次）
 *   aq（@67393-67395）→ parsedFilesEqualIgnoringOwner（两边展开并置 fileOwner=undefined
 *       后 zA 比较）
 *
 * 与 src/core/settingsState.ts（扩展侧孪生实现，来源 1046-744 行段）的关系：
 *   同族扩展侧副本（w1e/C1e/x1e/t7/A1e 的外层 bundle 对应物）已由该批次还原；
 *   本文件按 1:1 原则独立还原 CLI 内嵌副本（符号各自独立，不互相 import）。
 *
 * 依赖：fo → createSignalHub / mo → PerKeyLazyContainer（./runtimeBasics）、
 *       _i → isNestedSessionGateEnabled（./nestedSessionId；v7t 在本构建内无赋值点，
 *       恒为 false——见 nestedSessionId.ts 头注）、iT = require("path")（@60016）。
 */

import * as nodePath from "node:path";
import { createSignalHub, PerKeyLazyContainer, type CliSignalHub } from "./runtimeBasics";
import { isNestedSessionGateEnabled } from "./nestedSessionId";

// ============================================================================
// TIe / zA / w7t / C7t / kIe（@66982-67020）：深比较原语
// ============================================================================

/** TIe（@66982-66984）：参与深比较的"容器候选"判定（对象且非 null）。 */
function isDeepEqualCandidate(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

/**
 * zA（@66985-66987）：设置领域深比较入口。
 * 即 w7t(a, b, Object.entries, true)——键集必须严格相等（多键/少键/键名不同均不等），
 * 循环引用可容忍（同对可重复访问）。
 */
export function deepEqualSettings(a: unknown, b: unknown): boolean {
  return deepEqualWalk(a, b, Object.entries, true);
}

/**
 * w7t（@66988-67012）：栈式成对下推深比较。
 * 控制流：栈非空即弹出 [s, a]；任一非容器候选则按 `s !== a` 判定；
 * 以 Map<object, Set<object>> 记忆化已访问 (s, a) 对——已见且 cycleTolerant 则跳过，
 * 已见且不容忍循环则判不等，未见则登记；随后右值键表入 Map，要求
 * C7t(s, a)（容器种类一致）且左键数 === 右键数，逐键下推 [左值, 右值]。
 */
function deepEqualWalk(
  a: unknown,
  b: unknown,
  entriesOf: (value: object) => [string, unknown][],
  cycleTolerant: boolean,
): boolean {
  const visited = new Map<object, Set<object>>();
  const stack: [unknown, unknown][] = [[a, b]];
  while (stack.length > 0) {
    const [left, right] = stack.pop()!;
    if (!isDeepEqualCandidate(left) || !isDeepEqualCandidate(right)) {
      if (left !== right) return false;
      continue;
    }
    const leftVisited = visited.get(left);
    if (leftVisited !== undefined) {
      if (leftVisited.has(right)) continue;
      if (!cycleTolerant) return false;
      leftVisited.add(right);
    } else {
      visited.set(left, new Set([right]));
    }
    const rightEntries = new Map(entriesOf(right));
    const leftEntries = entriesOf(left);
    if (!sameContainerKind(left, right) || leftEntries.length !== rightEntries.size) return false;
    for (const [key, leftValue] of leftEntries) {
      if (!rightEntries.has(key)) return false;
      stack.push([leftValue, rightEntries.get(key)!]);
    }
  }
  return true;
}

/** C7t（@67013-67016）：容器种类一致性（数组须双方皆数组且等长，否则须皆普通对象）。 */
function sameContainerKind(left: object, right: object): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length;
  }
  return isPlainObjectValue(left) && isPlainObjectValue(right);
}

/** kIe（@67017-67020）：普通对象判定（原型为 Object.prototype 或 null）。 */
function isPlainObjectValue(value: object): boolean {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// ============================================================================
// 解析后设置文档形状（由消费点 sq/RIe/aq/walkReadManagedFileIn 反推的最小结构面）
// ============================================================================

/** 层级条目：受管层级表（x1e tiers/baseline）值的形状（settings/unfiltered/legacy）。 */
export interface TierEntry {
  settings: Record<string, unknown> | null;
  unfiltered: Record<string, unknown> | null;
  legacy?: Record<string, unknown> | null;
  [extra: string]: unknown;
}

/** 解析后的设置文件记录（parsedFiles/firstReads 的值；errors/fileOwner 为消费点实证字段）。 */
export interface ParsedSettingsDocument extends TierEntry {
  errors: unknown[];
  fileOwner?: unknown;
}

/** 目录清单（folderListings/walkedFolders/seedFolderListing 的值：文件名数组）。 */
export type FolderListing = readonly string[];

/**
 * 设置来源键。本区间实证字面量："userSettings"（seedParsedFile 写 lastSeededUserLayer）、
 * "policySettings"（dropDerivedCaches/unseedParsedFile/clearFolderListing/seedFolderListing）。
 */
export type SettingsSourceKey = string;

/** 安装判定三元结果（policyInstallVerdict / folderInstallVerdict）。 */
export type PolicyInstallVerdict = "install" | "raced" | "deferred";

// ============================================================================
// sq / RIe / T7t（@67151-67168）：层级条目归一化（置于 TierEntry 消费点之前仅依声明顺序）
// ============================================================================

/** sq（@67151-67153）：空对象 → null（源码对 undefined 会抛错，调用点保证非 undefined）。 */
function emptyObjectToNull(value: Record<string, unknown> | null): Record<string, unknown> | null {
  return value !== null && Object.keys(value).length === 0 ? null : value;
}

/**
 * RIe（@67154-67161）：构造用于比较的层级条目副本。
 * settings/unfiltered 恒经 sq；legacy 仅在 !== void 0 时以 sq 归一化（保留键存在性差异）。
 */
function normalizeTierEntryForCompare(entry: TierEntry): TierEntry {
  return {
    ...entry,
    settings: emptyObjectToNull(entry.settings),
    unfiltered: emptyObjectToNull(entry.unfiltered),
    ...(entry.legacy !== undefined && { legacy: emptyObjectToNull(entry.legacy) }),
  };
}

/**
 * T7t（@67162-67168）：收集两个层级表中不同的键。
 * 键集 = baseline 全部键 ∪ current 中 baseline 没有的键；逐键取值，
 * falsy 值短路直传（`r && RIe(r)`），深比较归一化结果，不等者入选。
 */
function collectDifferingTierKeys(baseline: RepoTierMap, current: RepoTierMap): string[] {
  return [...baseline.keys(), ...[...current.keys()].filter((key) => !baseline.has(key))].filter((key) => {
    const before = baseline.get(key);
    const after = current.get(key);
    return !deepEqualSettings(
      before && normalizeTierEntryForCompare(before),
      after && normalizeTierEntryForCompare(after),
    );
  });
}

// ============================================================================
// w1e（@67021-67040）：受管文档链接遍历缓存
// ============================================================================

/**
 * w1e → CliManagedDocumentLinks：受管（policy）文档/目录符号链接的遍历缓存。
 * walked：键 → 链接目标记录（noteWalked 以 thunk 惰性登记，仅首次生效）；
 * folderIsLink：目录是否为链接；managedMcp：受管 MCP 配置单值（默认 null）。
 */
export class CliManagedDocumentLinks {
  walked = new Map<string, unknown>();
  folderIsLink = new Map<string, boolean>();
  managedMcp: unknown = null;

  clearWalk(): void {
    this.walked.clear();
    this.folderIsLink.clear();
  }

  /** noteWalked（@67027-67029）：键未登记时以 produce() 求值并登记（惰性、只算一次）。 */
  noteWalked(key: string, produce: () => unknown): void {
    if (!this.walked.has(key)) this.walked.set(key, produce());
  }

  linkOf(key: string): unknown {
    return this.walked.get(key) ?? null;
  }

  isLinked(key: string): boolean {
    return this.linkOf(key) !== null;
  }

  all(): unknown[] {
    return [...this.walked.values(), this.managedMcp].filter((value) => value !== null);
  }
}

// ============================================================================
// x7t（@67041-67052）：受管文件属主/写权限判定
// ============================================================================

/** stat 最小结构面（uid/mode 必有，gid 可缺）。 */
export interface ManagedFileOwnershipStat {
  uid: number;
  gid?: number;
  mode: number;
}

export interface ManagedFileOwnershipInput {
  file?: ManagedFileOwnershipStat;
  folder?: ManagedFileOwnershipStat;
  euid?: number;
  groups: () => number[];
  posix: boolean;
}

/**
 * x7t → checkManagedFileOwnership：三态判定 boolean | undefined。
 * 控制流：非 POSIX 或 euid 未知 → undefined；root → true；
 * 对 file/folder 逐一（缺者跳过）：属主命中或"其他位可写"（mode & 0o2，源码十进制字面量 2）
 * → true；无"组可写"位（mode & 0o20，源码十进制字面量 16）→ false；gid 未知 → undefined，
 * 否则 groups().includes(gid)。
 * 汇总：任一 true → true；统计不足两份或含 undefined → undefined；否则 false。
 */
export function checkManagedFileOwnership({
  file,
  folder,
  euid,
  groups,
  posix,
}: ManagedFileOwnershipInput): boolean | undefined {
  if (!posix || euid === undefined) return undefined;
  if (euid === 0) return true;
  const stats = [file, folder].filter((stat): stat is ManagedFileOwnershipStat => stat !== undefined);
  const verdicts = stats.map((stat) => {
    if (stat.uid === euid || (stat.mode & 0o2) !== 0) return true;
    if ((stat.mode & 0o20) === 0) return false;
    return stat.gid === undefined ? undefined : groups().includes(stat.gid);
  });
  if (verdicts.includes(true)) return true;
  return stats.length < 2 || verdicts.includes(undefined) ? undefined : false;
}

// ============================================================================
// C1e（@67053-67067）：受管文件保护账本
// ============================================================================

/**
 * C1e → CliManagedFileProtections：受管文件保护账本。
 * 账本键为文件/目录路径字符串（Map 键，无额外字符串字面量）；documents 记录已核验的
 * 受管文档，folderOwners 记录目录属主，siblingRecords 记录同目录旁证；
 * setsOrgPin 为"是否写入 org pin"旗标。
 */
export class CliManagedFileProtections {
  documents = new Map<string, unknown>();
  folderOwners = new Map<string, unknown>();
  siblingRecords = new Map<string, unknown>();
  setsOrgPin = false;

  clear(): void {
    this.documents.clear();
    this.folderOwners.clear();
    this.siblingRecords.clear();
    this.setsOrgPin = false;
  }

  note(path: string, document: unknown): void {
    this.documents.set(path, document);
  }

  all(): [string, unknown][] {
    return [...this.documents];
  }
}

// ============================================================================
// A7t（@67068-67080）：hooked-merge 状态工厂
// ============================================================================

/** A7t 返回的 hooked-merge 状态结构面（字段名逐字保留）。 */
export interface HookedMergeState {
  answers: unknown;
  computed: unknown;
  pass: Promise<unknown>;
  queuedFor: unknown;
  isAnnouncing: boolean;
  askedOf: string;
  askedAbout: unknown;
  visited: unknown[];
  unsettled: Set<unknown>;
}

/** A7t → createHookedMergeState：pass 以已决议 Promise 起步，askedOf 为空串。 */
export function createHookedMergeState(): HookedMergeState {
  return {
    answers: null,
    computed: null,
    pass: Promise.resolve(),
    queuedFor: undefined,
    isAnnouncing: false,
    askedOf: "",
    askedAbout: null,
    visited: [],
    unsettled: new Set(),
  };
}

// ============================================================================
// x1e（@67081-67150）：repo 计费层级冻结（engage / release / abandon / linger）
// ============================================================================

/** 层级表：层级名（repo 键）→ 层级条目。 */
export type RepoTierMap = Map<string, TierEntry>;

/** engage() 返回的持有凭据。 */
export interface RepoTierEngagement {
  /** 释放：返回 { last } 表示是否为最后一个持有者（最后一个持有者清空全部状态）。 */
  release(): { last: boolean };
  /** 弃置：与 release 不同，最后一个持有者弃置时回滚到 engage 前快照（而非清空）。 */
  abandon(): void;
}

/**
 * x1e → CliRepoTierFreeze：repo 计费层级冻结状态机。
 * - holders：引用计数；tiers：当前层级表；baseline：参与 differingTiers 对比的基线表；
 *   lingering：无持有者时供 tier() 惰性刷新的 thunk（返回 undefined 即自行清除）。
 * - tier()：无持有者且有 lingering 时先刷新（thunk 结果为 undefined 时清除 lingering，
 *   无论何种结果都写入 tiers）再查表。
 * - engage()：仅当从 0 持有者起步时重算 tiers（produceTiers）与 baseline
 *   （produceBaseline ?? produceTiers）；若有遗留 lingering 则先快照到局部 previous
 *   （abandon 时回滚用）并清空；持有者 +1。release 到 0 → 全清空；
 *   abandon 到 0 → 回滚 previous 的 tiers/lingering、清空 baseline。
 * - whileLive()：临时摘除 tiers/lingering 执行动作，finally 恢复。
 * - rebaseline()：仅对给定键按 produce 的新值更新 baseline（缺失键删除）。
 * - linger()：仅当无持有者时直接驻留 tiers/lingering 并清 baseline。
 */
export class CliRepoTierFreeze {
  holders = 0;
  tiers!: RepoTierMap | undefined;
  baseline!: RepoTierMap | undefined;
  lingering!: (() => RepoTierMap | undefined) | undefined;

  tier(name: string): TierEntry | undefined {
    if (this.holders === 0 && this.lingering !== undefined) {
      const refreshed = this.lingering();
      if (refreshed === undefined) this.lingering = undefined;
      this.tiers = refreshed;
    }
    return this.tiers?.get(name);
  }

  engage(produceTiers: () => RepoTierMap, produceBaseline?: () => RepoTierMap): RepoTierEngagement {
    let previous: { tiers: RepoTierMap | undefined; lingering: (() => RepoTierMap | undefined) | undefined } | undefined;
    if (this.holders === 0) {
      const fresh = produceTiers();
      const baselineNow = produceBaseline?.() ?? fresh;
      if (this.lingering !== undefined) {
        previous = { tiers: this.tiers, lingering: this.lingering };
        this.lingering = undefined;
      }
      this.tiers = fresh;
      this.baseline = baselineNow;
    }
    this.holders++;
    let released = false;
    return {
      release: () => {
        if (released) return { last: false };
        released = true;
        this.holders--;
        if (this.holders > 0) return { last: false };
        this.tiers = undefined;
        this.lingering = undefined;
        this.baseline = undefined;
        return { last: true };
      },
      abandon: () => {
        if (released) return;
        released = true;
        this.holders--;
        if (this.holders === 0) {
          this.tiers = previous?.tiers;
          this.lingering = previous?.lingering;
          this.baseline = undefined;
        }
      },
    };
  }

  whileLive<T>(action: () => T): T {
    const savedTiers = this.tiers;
    const savedLingering = this.lingering;
    this.tiers = undefined;
    this.lingering = undefined;
    try {
      return action();
    } finally {
      this.tiers = savedTiers;
      this.lingering = savedLingering;
    }
  }

  baselineTier(name: string): TierEntry | undefined {
    return this.baseline?.get(name);
  }

  differingTiers(current: RepoTierMap): string[] {
    return this.baseline === undefined ? [] : collectDifferingTierKeys(this.baseline, current);
  }

  rebaseline(produce: RepoTierMap, keys: Iterable<string>): void {
    if (this.baseline === undefined) return;
    const next = new Map(this.baseline);
    for (const key of keys) {
      const value = produce.get(key);
      if (value === undefined) next.delete(key);
      else next.set(key, value);
    }
    this.baseline = next;
  }

  linger(tiers: RepoTierMap, lingering: () => RepoTierMap | undefined): void {
    if (this.holders === 0) {
      this.tiers = tiers;
      this.lingering = lingering;
      this.baseline = undefined;
    }
  }

  isHeld(): boolean {
    return this.holders > 0;
  }
}

// ============================================================================
// t7（@67169-67365）：设置管理器状态机
// ============================================================================

/**
 * t7 → CliSettingsManager：设置引擎状态机（本区间最重的 first-party 功能）。
 *
 * 状态分组（字段名逐字保留）：
 * - 派生缓存：mergedSettings（合并结果，null=失效）、perSource（按来源键缓存）、
 *   policy（受管策略合成结果 {}）、lastPolicyEnvComposition。
 * - 文件解析账本：parsedFiles（path → 解析结果）、primedFiles（已被"灌注"的路径，即
 *   从种子直接接纳、不算作磁盘读取）、retained（retain 层保留：path → {parsed}）、
 *   firstReads / ownWritesBeforeFirstCheck / firstReadsChecked（首次读/自有写记账）。
 * - 受管遍历：managedDocumentLinks（w1e）、managedFileProtections（C1e）、
 *   folderListings / walkedFolders / policyWalks / managedFileReads。
 * - 外部协作态：enabledSources / inlineFlagParse / pluginBase / pluginBaseLoaded /
 *   primer / lastSeededUserLayer（部分字段在本区间无赋值点，由区间外代码注入）。
 * - 时序与信号：epoch（invalidateAll 递增，种子凭 epoch 校验）、changed / invalidated
 *   （fo 信号）、backendReadResetTail / backgroundWorkTail（Promise 尾链）。
 * - 其他旗标：isLoadingFromDisk / autoModeUntrustedSourceWarned / parentLeftOutReason /
 *   systemSpaceServingLogged / systemAttestationContradicted / localStoreProbes /
 *   repoTierFreeze（x1e）/ hookedMerge（A7t）。
 */
export class CliSettingsManager {
  mergedSettings: unknown = null;
  perSource = new Map<string, unknown>();
  parsedFiles = new Map<string, ParsedSettingsDocument>();
  firstReads = new Map<string, unknown>();
  ownWritesBeforeFirstCheck = new Map<string, number>();
  firstReadsChecked = false;
  managedDocumentLinks = new CliManagedDocumentLinks();
  managedFileProtections = new CliManagedFileProtections();
  folderListings = new Map<string, FolderListing>();
  managedFileReads = new Map<string, unknown>();
  primedFiles = new Set<string>();
  policyWalks = 0;
  walkedFolders = new Map<string, FolderListing | null>();
  policy: Record<string, unknown> = {};
  lastPolicyEnvComposition: unknown = null;
  isLoadingFromDisk = false;
  autoModeUntrustedSourceWarned = false;
  parentLeftOutReason: string | null = null;
  changed: CliSignalHub = createSignalHub();
  internalWrites = new Map<string, unknown>();
  // 以下字段在源码中声明无初始化、由区间外代码赋值（还原为显式 unknown 形状）。
  enabledSources!: unknown;
  inlineFlagParse!: unknown;
  repoTierFreeze = new CliRepoTierFreeze();
  hookedMerge: HookedMergeState = createHookedMergeState();
  pluginBase!: unknown;
  epoch = 0;
  systemSpaceServingLogged = false;
  systemAttestationContradicted = false;
  backendReadResetTail: Promise<unknown> = Promise.resolve();
  backgroundWorkTail: Promise<unknown> = Promise.resolve();
  invalidated: CliSignalHub = createSignalHub();
  pluginBaseLoaded = false;
  primer!: unknown;
  lastSeededUserLayer!: { path: string; parsed: ParsedSettingsDocument } | undefined;
  localStoreProbes = new CliLocalStoreProbes();
  retained = new Map<string, { parsed: ParsedSettingsDocument }>();
  retainedListings = new Map<string, { names: FolderListing }>();

  // ---- 首次读 / 自有写记账（@67206-67225） -------------------------------

  /** noteFirstRead（@67206-67208）：首检未完成且未登记过时登记 (path, parsed)。 */
  noteFirstRead(path: string, parsed: unknown): void {
    if (!this.firstReadsChecked && !this.firstReads.has(path)) this.firstReads.set(path, parsed);
  }

  /** noteOwnWrite（@67209-67212）：首检未完成时对 path 的自有写计数 +1。 */
  noteOwnWrite(path: string): void {
    if (!this.firstReadsChecked)
      this.ownWritesBeforeFirstCheck.set(path, (this.ownWritesBeforeFirstCheck.get(path) ?? 0) + 1);
  }

  /** withdrawOwnWrite（@67213-67219）：撤回一次自有写（计数减到 0 即删键）。 */
  withdrawOwnWrite(path: string): void {
    const next = (this.ownWritesBeforeFirstCheck.get(path) ?? 0) - 1;
    if (next > 0) this.ownWritesBeforeFirstCheck.set(path, next);
    else this.ownWritesBeforeFirstCheck.delete(path);
  }

  /** forgetFirstReads（@67220-67224）：清空首次读/自有写记账；checkAgain 时重开首检窗口。 */
  forgetFirstReads({ checkAgain = false }: { checkAgain?: boolean } = {}): void {
    this.firstReads.clear();
    this.ownWritesBeforeFirstCheck.clear();
    if (checkAgain) this.firstReadsChecked = false;
  }

  // ---- 插件基座（@67225-67231） -------------------------------------------

  /** setPluginBase（@67225-67228）：设置 pluginBase 并置 pluginBaseLoaded。 */
  setPluginBase(base: unknown): void {
    this.pluginBase = base;
    this.pluginBaseLoaded = true;
  }

  clearPluginBase(): void {
    this.pluginBase = undefined;
  }

  // ---- 失效（@67232-67259） -----------------------------------------------

  /**
   * invalidateAll（@67232-67254）：全量失效。
   * epoch++ → 清派生缓存/解析账本/受管遍历/primed/policy → 视 options.userLayer ===
   * "retain" 且 _i() 且 primer 已注入：把 retained/retainedListings 重新灌注进
   * parsedFiles/primedFiles/folderListings；否则清空保留层。最后 invalidated.emit()。
   */
  invalidateAll(options?: { userLayer?: string }): void {
    this.epoch++;
    this.mergedSettings = null;
    this.perSource.clear();
    this.parsedFiles.clear();
    this.managedDocumentLinks.clearWalk();
    this.managedFileProtections.clear();
    this.primedFiles.clear();
    this.policyWalks = 0;
    this.walkedFolders.clear();
    this.folderListings.clear();
    this.policy = {};
    if (options?.userLayer === "retain" && isNestedSessionGateEnabled() && this.primer !== undefined) {
      for (const [path, record] of this.retained) {
        this.parsedFiles.set(path, record.parsed);
        this.primedFiles.add(path);
      }
      for (const [path, record] of this.retainedListings) this.folderListings.set(path, record.names);
    } else {
      this.retained.clear();
      this.retainedListings.clear();
    }
    this.invalidated.emit();
  }

  /** invalidatePolicyLayer（@67255-67258）：仅失效受管策略层。 */
  invalidatePolicyLayer(): void {
    this.mergedSettings = null;
    this.perSource.delete("policySettings");
    this.policy = {};
  }

  /** onInvalidate（@67259-67261）：订阅 invalidated 信号，返回退订函数。 */
  onInvalidate(listener: () => void): () => void {
    return this.invalidated.subscribe(listener);
  }

  // ---- 解析文件种子（@67262-67297） ---------------------------------------

  /**
   * seedParsedFile（@67262-67282）：外部把解析结果种入缓存（epoch 不符则拒绝）。
   * 与现有解析相同（aq 忽略 fileOwner 相等）则沿用旧对象（a = o），否则接纳新对象；
   * "userSettings" 来源同步 lastSeededUserLayer；内容变化或路径已 primed → 标记 primed；
   * retained 层同步 parsed；内容变化 → dropDerivedCaches(sourceKey)。返回是否接纳。
   */
  seedParsedFile(path: string, sourceKey: SettingsSourceKey, parsed: ParsedSettingsDocument, epoch: number): boolean {
    if (epoch !== this.epoch) return false;
    const existing = this.parsedFiles.get(path);
    const same = existing !== undefined && parsedFilesEqualIgnoringOwner(existing, parsed);
    const changed = !same;
    const accepted = same ? existing : parsed;
    this.parsedFiles.set(path, accepted);
    if (sourceKey === "userSettings") this.lastSeededUserLayer = { path, parsed: accepted };
    if (changed || this.primedFiles.has(path)) this.primedFiles.add(path);
    const retained = this.retained.get(path);
    if (retained !== undefined) retained.parsed = accepted;
    if (changed) this.dropDerivedCaches(sourceKey);
    return true;
  }

  /** walkReadDiffers（@67283-67285）：路径已有未 primed 解析且与新解析不同（真实磁盘变更信号）。 */
  walkReadDiffers(path: string, parsed: ParsedSettingsDocument): boolean {
    const existing = this.parsedFiles.get(path);
    return existing !== undefined && !this.primedFiles.has(path) && !deepEqualSettings(existing, parsed);
  }

  /**
   * unseedParsedFile（@67286-67292）：撤销种子（epoch 不符则忽略）。
   * 总是撤销 retained；路径未 primed，或为 policySettings 且已有过 policy 遍历 → 不动缓存；
   * 否则解除 primed/parsed 并 dropDerivedCaches(sourceKey)。
   */
  unseedParsedFile(path: string, sourceKey: SettingsSourceKey, epoch: number): void {
    if (epoch !== this.epoch) return;
    this.retained.delete(path);
    if (!this.primedFiles.has(path) || (sourceKey === "policySettings" && this.policyWalks > 0)) return;
    this.primedFiles.delete(path);
    this.parsedFiles.delete(path);
    this.dropDerivedCaches(sourceKey);
  }

  /** dropDerivedCaches（@67293-67297）：清该来源的 perSource、mergedSettings；受管层再清 policy。 */
  dropDerivedCaches(sourceKey: SettingsSourceKey): void {
    this.perSource.delete(sourceKey);
    this.mergedSettings = null;
    if (sourceKey === "policySettings") this.policy = {};
  }

  // ---- 目录清单与 policy 遍历（@67298-67325） ------------------------------

  /** primedFolderListing（@67298-67300）：仅在 _i() 生效时返回已灌注清单。 */
  primedFolderListing(path: string): FolderListing | undefined {
    return isNestedSessionGateEnabled() ? this.folderListings.get(path) : undefined;
  }

  /**
   * folderListingForPolicyWalk（@67301-67308）：policy 遍历前取清单（_i() 失效时直接返回）。
   * policyWalks++；若该目录尚未记录过 walkedFolders 或清单存在，则以（清单 ?? null）
   * 写入 walkedFolders（区分"没遍历过"与"遍历过但为空"）。返回清单（可 undefined）。
   */
  folderListingForPolicyWalk(path: string): FolderListing | undefined {
    if (!isNestedSessionGateEnabled()) return;
    this.policyWalks++;
    const listing = this.folderListings.get(path);
    if (!this.walkedFolders.has(path) || listing !== undefined) this.walkedFolders.set(path, listing ?? null);
    return listing;
  }

  /** noteWalkListing（@67309-67311）：真实遍历完成后记录清单（仅 _i() 生效时）。 */
  noteWalkListing(path: string, listing: FolderListing): void {
    if (!isNestedSessionGateEnabled()) return;
    this.walkedFolders.set(path, listing);
  }

  /** policyWalkCount（@67312-67314）：policy 遍历计数只读访问器。 */
  get policyWalkCount(): number {
    return this.policyWalks;
  }

  /**
   * policyInstallVerdict（@67315-67321）：受管策略文件写入前判定。
   * 无既有解析或忽略 fileOwner 后相同 → "install"；既有解析未 primed → "raced"；
   * 尚无 policy 遍历 → "install"；遍历数超预算 → "raced"，否则 "deferred"。
   */
  policyInstallVerdict(path: string, parsed: ParsedSettingsDocument, walkBudget: number): PolicyInstallVerdict {
    const existing = this.parsedFiles.get(path);
    if (existing === undefined || parsedFilesEqualIgnoringOwner(existing, parsed)) return "install";
    if (!this.primedFiles.has(path)) return "raced";
    if (this.policyWalks === 0) return "install";
    return this.policyWalks > walkBudget ? "raced" : "deferred";
  }

  /**
   * folderInstallVerdict（@67322-67328）：受管 drop-in 目录写入前判定。
   * 目录未被遍历过：存在解析在外的 drop-in → "raced"，否则 "install"；
   * 已遍历且清单与现状相同 → "install"；否则遍历数超预算 → "raced"，否则 "deferred"。
   */
  folderInstallVerdict(path: string, listing: FolderListing, walkBudget: number): PolicyInstallVerdict {
    if (!this.walkedFolders.has(path)) return this.hasParsedDropInOutside(path, listing) ? "raced" : "install";
    const recorded = this.walkedFolders.get(path);
    if (recorded !== null && recorded !== undefined && deepEqualSettings(recorded, listing)) return "install";
    return this.policyWalks > walkBudget ? "raced" : "deferred";
  }

  /**
   * seedFolderListing（@67329-67338）：种入目录清单（epoch 不符拒绝）。
   * retainedListings 同步 names；若已有旧清单且与新清单不同 → dropDerivedCaches("policySettings")。
   */
  seedFolderListing(path: string, listing: FolderListing, epoch: number): boolean {
    if (epoch !== this.epoch) return false;
    const previous = this.folderListings.get(path);
    this.folderListings.set(path, listing);
    const retained = this.retainedListings.get(path);
    if (retained !== undefined) retained.names = listing;
    if (previous !== undefined && !deepEqualSettings(previous, listing)) this.dropDerivedCaches("policySettings");
    return true;
  }

  // ---- 遍历辅助（@67339-67356） -------------------------------------------

  /**
   * walkReadManagedFileIn（@67339-67349）：是否存在"会命中本次遍历"的未 primed 解析记录——
   * 路径不含 NUL（\x00）、有 settings 或有 errors、且（恰为目标路径或其父目录为给定目录）。
   */
  walkReadManagedFileIn(path: string, folder: string): boolean {
    for (const [parsedPath, parsed] of this.parsedFiles)
      if (
        !parsedPath.includes("\x00") &&
        !this.primedFiles.has(parsedPath) &&
        (parsed.settings !== null || parsed.errors.length > 0) &&
        (parsedPath === path || nodePath.dirname(parsedPath) === folder)
      )
        return true;
    return false;
  }

  /** walkRead（@67350-67352）：该路径是否有未 primed 的解析记录（即需要真实重读）。 */
  walkRead(path: string): boolean {
    return this.parsedFiles.has(path) && !this.primedFiles.has(path);
  }

  /**
   * hasParsedDropInOutside（@67353-67356）：在给定目录下、不在 keepNames 名单内的
   * 未 primed 解析记录（drop-in 竞争检测）。
   */
  hasParsedDropInOutside(folder: string, keepNames: FolderListing): boolean {
    for (const parsedPath of this.parsedFiles.keys())
      if (
        !parsedPath.includes("\x00") &&
        !this.primedFiles.has(parsedPath) &&
        nodePath.dirname(parsedPath) === folder &&
        !keepNames.includes(nodePath.basename(parsedPath))
      )
        return true;
    return false;
  }

  // ---- 保留层（@67357-67365） ---------------------------------------------

  /** clearFolderListing（@67357-67363）：epoch 不符忽略；撤销保留；仅当当前有清单且未遍历过时清除并失效。 */
  clearFolderListing(path: string, epoch: number): void {
    if (epoch !== this.epoch) return;
    this.retainedListings.delete(path);
    if (!this.folderListings.has(path) || this.walkedFolders.has(path)) return;
    this.folderListings.delete(path);
    this.dropDerivedCaches("policySettings");
  }

  /**
   * retainLayer（@67364-67370）：保留该路径的解析层（与现有解析忽略 fileOwner 相同则沿用旧对象），
   * 返回按引用撤销的退订函数。
   */
  retainLayer(path: string, parsed: ParsedSettingsDocument): () => void {
    const existing = this.parsedFiles.get(path);
    const record = { parsed: existing !== undefined && parsedFilesEqualIgnoringOwner(existing, parsed) ? existing : parsed };
    this.retained.set(path, record);
    return () => {
      if (this.retained.get(path) === record) this.retained.delete(path);
    };
  }

  /** dropRetainedLayer（@67371-67372）：直接撤销保留层。 */
  dropRetainedLayer(path: string): void {
    this.retained.delete(path);
  }

  /** retainFolderListing（@67373-67380）：保留目录清单，返回按引用撤销的退订函数。 */
  retainFolderListing(path: string, names: FolderListing): () => void {
    const record = { names };
    this.retainedListings.set(path, record);
    return () => {
      if (this.retainedListings.get(path) === record) this.retainedListings.delete(path);
    };
  }
}

// ============================================================================
// A1e（@67366-67391）：本地存储探针
// ============================================================================

/**
 * A1e → CliLocalStoreProbes：本地存储属主/家目录探针的记忆化缓存。
 * canonicalRootOwnerUids：按 root 记忆化 `probe(root)` 结果；
 * primeCanonicalRootOwnerUids：预填（已存在返回 false）；
 * normalizedRealHomeDir：realHomeDir 惰性归一化记忆化。
 */
export class CliLocalStoreProbes {
  ownerUidsByRoot = new Map<string, unknown>();
  realHomeDir: string | undefined = undefined;

  canonicalRootOwnerUids(root: string, probe: (root: string) => unknown): unknown {
    const cached = this.ownerUidsByRoot.get(root);
    if (cached !== undefined) return cached;
    const probed = probe(root);
    this.ownerUidsByRoot.set(root, probed);
    return probed;
  }

  hasCanonicalRootOwnerUids(root: string): boolean {
    return this.ownerUidsByRoot.has(root);
  }

  primeCanonicalRootOwnerUids(root: string, ownerUids: unknown): boolean {
    if (this.ownerUidsByRoot.has(root)) return false;
    this.ownerUidsByRoot.set(root, ownerUids);
    return true;
  }

  clearCanonicalRootOwnerUids(): void {
    this.ownerUidsByRoot.clear();
  }

  normalizedRealHomeDir(resolve: () => string): string {
    this.realHomeDir ??= resolve();
    return this.realHomeDir;
  }

  clearNormalizedRealHomeDir(): void {
    this.realHomeDir = undefined;
  }
}

// ============================================================================
// k7t（@67392）+ aq（@67393-67395）：单例 memo 与忽略 fileOwner 的比较
// ============================================================================

/**
 * k7t → cliSettingsManagerMemo：per-host 设置管理器 memo 容器
 * （mo → PerKeyLazyContainer，键为宿主对象）。bundle 唯一消费点 @94884：
 * `k7t.of(E_().host)` —— E_（宿主提供器）归其他批次，接线时以宿主对象为键调用 of()。
 */
export const cliSettingsManagerMemo = new PerKeyLazyContainer<CliSettingsManager>(() => new CliSettingsManager());

/**
 * aq → parsedFilesEqualIgnoringOwner：两边展开并置 fileOwner = undefined 后做深比较
 * （fileOwner 属本地环境观测，不参与"内容是否变化"判定）。
 */
export function parsedFilesEqualIgnoringOwner(a: ParsedSettingsDocument, b: ParsedSettingsDocument): boolean {
  return deepEqualSettings({ ...a, fileOwner: undefined }, { ...b, fileOwner: undefined });
}
