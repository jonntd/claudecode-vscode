/**
 * settingsState —— 设置管理器状态层（原始符号 voe 及其配套原语）。
 *
 * 来源：vendor/bundle.pretty.js 1095-1466
 *   - m2  1095-1114   托管文档链接 walk 缓存
 *   - h2  1115-1129   托管文件保护记录
 *   - yoe 1130        空占位钩子（无副作用）
 *   - boe 1131-1143   hooked merge 状态工厂
 *   - _2  1144-1213   repo tier 冻结（engage/release/abandon/linger）
 *   - g2/Soe/Vnt 1214-1231  tier 记录规范化与差异比较
 *   - Eoe 1232        空占位钩子（无副作用）
 *   - voe 1233-1429   设置管理器状态（SettingsState）
 *   - woe 1430-1455   本地存储探测缓存（canonical root owner uids / real home dir）
 *   - y2  1456-1458   解析文件等价比较（剥离 fileOwner）
 *   - Coe 1460-1466   模块初始化（pw=path、Ynt=per-host 容器）
 *
 * 原始压缩符号 → 新命名对照表：
 *   m2   → ManagedDocumentLinks            （类）
 *   h2   → ManagedFileProtections          （类）
 *   yoe  → （空占位钩子，还原省略：无副作用）
 *   boe  → createHookedMergeState          （函数）；返回类型 HookedMergeState
 *   _2   → TierFreeze                      （类）
 *   g2   → emptyObjectToNull               （函数）
 *   Soe  → normalizeTierRecordForCompare   （函数）
 *   Vnt  → differingTierNames              （函数）
 *   Eoe  → （空占位钩子，还原省略：无副作用）
 *   voe  → SettingsState                   （类）
 *   woe  → LocalStoreProbes                （类）
 *   y2   → parsedSettingsFileEqualIgnoringOwner（函数）
 *   pw   → path（node:path 模块）
 *   Ynt  → settingsStateContainer（PerHostStateContainer<SettingsState>，lt 的 per-host 容器）
 *   sn   → SettingsSignal / createSettingsSignal（本地最小实现，见下方 TODO(接线)）
 *   yn   → primingDebugEnabled（本地注入点，见下方 TODO(接线)）
 *   wh   → settingsDeepEqual（本地注入点，见下方 TODO(接线)）
 *
 * 可观察字符串（逐字保留）：
 *   - 设置源名："userSettings" / "policySettings"
 *   - 保留层开关："retain"（invalidateAll 的 options.userLayer）
 *   - 安装裁决："install" / "raced" / "deferred"
 *   - drop-in 判定的 NUL 哨兵："\x00"（路径分隔内嵌）
 *
 * 注入点（TODO(接线)）：
 *   - wireSettingsDeepEqual：接基础协议批次的 wh（bundle.pretty.js:1056-1091，src/core/perHostContext.ts 的 deepEqual）。
 *     默认实现仅为引用相等占位——未接线时所有深度比较均判"已变化"，派生缓存会频繁失效。
 *   - wirePrimingDebugEnabled：接 yn()（bundle.pretty.js:1036-1038，读 Wnt；本 bundle 中 Wnt 无赋值点，
 *     即发布产物中恒为 false，故默认 () => false 与发布行为一致；同 src/core/perHostContext.ts 的 isDebugEnabled）。
 *   - lt：PerHostStateContainer 为本地最小实现（WeakMap 语义与原语一致），
 *     接线时替换为 src/core/perHostContext.ts 的 PerHostContext。
 *   - createSettingsSignal：接 sn()（bundle.pretty.js:862-881）。
 *     原版 subscribe 会经 vh(t) 包装（[还原省略]）；原版 emit 支持任意参数，本层三处（changed/invalidated
 *     及其 emit 点）均为无参 emit，故接口按无参签名声明。
 */

import * as path from "path";

/* ------------------------------------------------------------------ */
/* 注入点：wh / yn / sn / lt（原语由基础协议批次提供，此处本地最小化） */
/* ------------------------------------------------------------------ */

// TODO(接线): wh 深比较原语（bundle.pretty.js:1056-1091）
export type SettingsDeepEqualFn = (a: unknown, b: unknown) => boolean;
let settingsDeepEqual: SettingsDeepEqualFn = (a, b) => a === b;
export function wireSettingsDeepEqual(fn: SettingsDeepEqualFn): void {
  settingsDeepEqual = fn;
}

// TODO(接线): yn() 调试开关（bundle.pretty.js:1036-1038；Wnt 在 bundle 中无赋值点 → 恒 false）
let primingDebugEnabled: () => boolean = () => false;
export function wirePrimingDebugEnabled(fn: () => boolean): void {
  primingDebugEnabled = fn;
}

// TODO(接线): sn() 信号原语（bundle.pretty.js:862-881）；vh 包装 [还原省略]
export interface SettingsSignal {
  subscribe(listener: () => void): () => void;
  emit(): void;
  clear(): void;
}
function createSettingsSignal(): SettingsSignal {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(): void {
      let collected: unknown[] | undefined;
      for (const listener of listeners) {
        try {
          listener();
        } catch (error) {
          (collected ??= []).push(error);
        }
      }
      if (collected) {
        throw collected.length === 1 ? collected[0] : new AggregateError(collected, "Signal listener(s) threw");
      }
    },
    clear(): void {
      listeners.clear();
    },
  };
}

// TODO(接线): lt per-host 容器原语（bundle.pretty.js:1040-1054）；WeakMap 语义一致的最小实现
class PerHostStateContainer<T> {
  #createState: () => T;
  #states = new WeakMap<object, T>();
  constructor(createState: () => T) {
    this.#createState = createState;
  }
  of(host: object): T {
    const existing = this.#states.get(host);
    if (existing !== undefined) return existing;
    const created = this.#createState();
    this.#states.set(host, created);
    return created;
  }
}

/* ------------------------------------------------------------------ */
/* 共享记录类型                                                        */
/* ------------------------------------------------------------------ */

/**
 * 解析后的设置文件记录（parsedFiles 的值类型）。
 * TODO(接线): 除下列字段外的其余字段（mtime/stat 等）经索引签名透传，形状由设置解析层最终定义。
 */
export interface ParsedSettingsFile {
  /** 合并后的 settings 对象；空对象会在比较时规范化为 null（g2 语义） */
  settings: Record<string, unknown> | null;
  /** 未过滤的 settings 对象（g2 语义同上） */
  unfiltered: Record<string, unknown> | null;
  /** 解析错误列表（walkReadManagedFileIn 以 errors.length 判定） */
  errors: unknown[];
  /** 文件属主信息（y2 比较时剥离） */
  fileOwner?: unknown;
  /** 旧版层级记录（仅存在时参与 Soe 规范化） */
  legacy?: Record<string, unknown> | null;
  [key: string]: unknown;
}

/** 设置源名（本层出现的逐字字面量；完整 source 联合由设置解析层定义） */
export type SettingsSourceName = "userSettings" | "policySettings";

/** policyInstallVerdict / folderInstallVerdict 的裁决值 */
export type PolicyInstallVerdict = "install" | "raced" | "deferred";

/** retainLayer 的保留记录（retained 的值类型） */
export interface RetainedLayerRecord {
  parsed: ParsedSettingsFile;
}

/** retainFolderListing 的保留记录（retainedListings 的值类型） */
export interface RetainedListingRecord {
  names: string[];
}

/* ------------------------------------------------------------------ */
/* m2 → ManagedDocumentLinks（1095-1114）                              */
/* ------------------------------------------------------------------ */

/** 托管文档链接记录。TODO(接线): 形状由托管文档解析层定义 */
export interface ManagedDocumentLinkRecord {}

/** m2 → ManagedDocumentLinks：托管文档链接的按文件夹 walk 缓存 */
export class ManagedDocumentLinks {
  /** 文件夹路径 → 链接记录 */
  walked = new Map<string, ManagedDocumentLinkRecord>();
  /** 文件夹路径 → 是否为链接（由 walk 过程写入） */
  folderIsLink = new Map<string, boolean>();
  /** 托管 MCP 单例记录 */
  managedMcp: ManagedDocumentLinkRecord | null = null;

  clearWalk(): void {
    this.walked.clear();
    this.folderIsLink.clear();
  }
  noteWalked(key: string, load: () => ManagedDocumentLinkRecord): void {
    if (!this.walked.has(key)) this.walked.set(key, load());
  }
  linkOf(key: string): ManagedDocumentLinkRecord | null {
    return this.walked.get(key) ?? null;
  }
  isLinked(key: string): boolean {
    return this.linkOf(key) !== null;
  }
  all(): ManagedDocumentLinkRecord[] {
    return [...this.walked.values(), this.managedMcp].filter(
      (entry): entry is ManagedDocumentLinkRecord => entry !== null,
    );
  }
}

/* ------------------------------------------------------------------ */
/* h2 → ManagedFileProtections（1115-1129）                            */
/* ------------------------------------------------------------------ */

/** 托管文件保护记录。TODO(接线): 形状由托管文件保护解析层定义 */
export interface ManagedFileProtectionRecord {}

/** h2 → ManagedFileProtections：托管文件保护的文档/属主/兄弟记录 */
export class ManagedFileProtections {
  documents = new Map<string, ManagedFileProtectionRecord>();
  /** TODO(接线): 值形状由调用层定义 */
  folderOwners = new Map<string, unknown>();
  /** TODO(接线): 值形状由调用层定义 */
  siblingRecords = new Map<string, unknown>();
  setsOrgPin = false;

  clear(): void {
    this.documents.clear();
    this.folderOwners.clear();
    this.siblingRecords.clear();
    this.setsOrgPin = false;
  }
  note(key: string, record: ManagedFileProtectionRecord): void {
    this.documents.set(key, record);
  }
  all(): [string, ManagedFileProtectionRecord][] {
    return [...this.documents];
  }
}

/* ------------------------------------------------------------------ */
/* boe → createHookedMergeState（1131-1143）                           */
/* ------------------------------------------------------------------ */

/** boe 返回的 hooked merge 状态。TODO(接线): answers/computed/askedAbout/queuedFor 的载荷形状由调用层定义 */
export interface HookedMergeState {
  answers: unknown;
  computed: unknown;
  pass: Promise<unknown>;
  queuedFor: string | undefined;
  isAnnouncing: boolean;
  askedOf: string;
  askedAbout: unknown;
  visited: unknown[];
  unsettled: Set<unknown>;
}

/** boe → createHookedMergeState */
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

/* ------------------------------------------------------------------ */
/* g2/Soe/Vnt → tier 记录规范化与差异比较（1214-1231）                  */
/* ------------------------------------------------------------------ */

/** g2 → emptyObjectToNull：空对象视为 null */
function emptyObjectToNull(value: Record<string, unknown> | null): Record<string, unknown> | null {
  return value !== null && Object.keys(value).length === 0 ? null : value;
}

/** Soe → normalizeTierRecordForCompare：比较前把空对象 settings/unfiltered（及 legacy）规范化为 null */
function normalizeTierRecordForCompare(record: ParsedSettingsFile): ParsedSettingsFile {
  return {
    ...record,
    settings: emptyObjectToNull(record.settings),
    unfiltered: emptyObjectToNull(record.unfiltered),
    ...(record.legacy !== undefined && { legacy: emptyObjectToNull(record.legacy) }),
  };
}

/** Vnt → differingTierNames：两 tier 表中规范化后不相等的键名（含仅在单侧出现的键） */
function differingTierNames(
  baseline: Map<string, ParsedSettingsFile>,
  current: Map<string, ParsedSettingsFile>,
): string[] {
  return [...baseline.keys(), ...[...current.keys()].filter((name) => !baseline.has(name))].filter((name) => {
    const left = baseline.get(name);
    const right = current.get(name);
    return !settingsDeepEqual(left && normalizeTierRecordForCompare(left), right && normalizeTierRecordForCompare(right));
  });
}

/* ------------------------------------------------------------------ */
/* _2 → TierFreeze（1144-1213）                                        */
/* ------------------------------------------------------------------ */

/** engage 返回的持有凭据 */
export interface TierEngagement {
  release: () => { last: boolean };
  abandon: () => void;
}

/** _2 → TierFreeze：repo tier 设置的冻结/基线比较（holders 计数语义） */
export class TierFreeze {
  holders = 0;
  tiers: Map<string, ParsedSettingsFile> | undefined;
  baseline: Map<string, ParsedSettingsFile> | undefined;
  lingering: (() => Map<string, ParsedSettingsFile> | undefined) | undefined;

  tier(name: string): ParsedSettingsFile | undefined {
    if (this.holders === 0 && this.lingering !== undefined) {
      const restored = this.lingering();
      if (restored === undefined) this.lingering = undefined;
      this.tiers = restored;
    }
    return this.tiers?.get(name);
  }

  engage(
    build: () => Map<string, ParsedSettingsFile>,
    buildBaseline?: () => Map<string, ParsedSettingsFile>,
  ): TierEngagement {
    let savedLingering:
      | {
          tiers: Map<string, ParsedSettingsFile> | undefined;
          lingering: (() => Map<string, ParsedSettingsFile> | undefined) | undefined;
        }
      | undefined;
    if (this.holders === 0) {
      const built = build();
      const baselineValue = buildBaseline?.() ?? built;
      if (this.lingering !== undefined) {
        savedLingering = { tiers: this.tiers, lingering: this.lingering };
        this.lingering = undefined;
      }
      this.tiers = built;
      this.baseline = baselineValue;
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
          this.tiers = savedLingering?.tiers;
          this.lingering = savedLingering?.lingering;
          this.baseline = undefined;
        }
      },
    };
  }

  whileLive<T>(fn: () => T): T {
    const savedTiers = this.tiers;
    const savedLingering = this.lingering;
    this.tiers = undefined;
    this.lingering = undefined;
    try {
      return fn();
    } finally {
      this.tiers = savedTiers;
      this.lingering = savedLingering;
    }
  }

  baselineTier(name: string): ParsedSettingsFile | undefined {
    return this.baseline?.get(name);
  }

  differingTiers(current: Map<string, ParsedSettingsFile>): string[] {
    return this.baseline === undefined ? [] : differingTierNames(this.baseline, current);
  }

  rebaseline(current: Map<string, ParsedSettingsFile>, names: string[]): void {
    if (this.baseline === undefined) return;
    const next = new Map(this.baseline);
    for (const name of names) {
      const value = current.get(name);
      if (value === undefined) next.delete(name);
      else next.set(name, value);
    }
    this.baseline = next;
  }

  linger(tiers: Map<string, ParsedSettingsFile>, lingering: () => Map<string, ParsedSettingsFile> | undefined): void {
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

/* ------------------------------------------------------------------ */
/* voe → SettingsState（1233-1429）                                    */
/* ------------------------------------------------------------------ */

/** voe → SettingsState：设置管理器的全部缓存/计数/保留层状态 */
export class SettingsState {
  mergedSettings: Record<string, unknown> | null = null;
  /** 设置源名 → 派生的 per-source 设置缓存（dropDerivedCaches 以源名删除） */
  perSource = new Map<string, ParsedSettingsFile>();
  parsedFiles = new Map<string, ParsedSettingsFile>();
  /** TODO(接线): 首读记录值（时间戳/stat）由调用层定义 */
  firstReads = new Map<string, unknown>();
  ownWritesBeforeFirstCheck = new Map<string, number>();
  firstReadsChecked = false;
  managedDocumentLinks = new ManagedDocumentLinks();
  managedFileProtections = new ManagedFileProtections();
  folderListings = new Map<string, string[]>();
  /** TODO(接线): 值形状由调用层定义 */
  managedFileReads = new Map<string, unknown>();
  primedFiles = new Set<string>();
  policyWalks = 0;
  walkedFolders = new Map<string, string[] | null>();
  policy: Record<string, unknown> = {};
  /** TODO(接线): 策略环境组合的形状由调用层定义 */
  lastPolicyEnvComposition: unknown = null;
  isLoadingFromDisk = false;
  autoModeUntrustedSourceWarned = false;
  parentLeftOutReason: string | null = null;
  changed = createSettingsSignal();
  /** TODO(接线): 值形状由调用层定义 */
  internalWrites = new Map<string, unknown>();
  /** TODO(接线): 由调用层写入（启用源集合） */
  enabledSources: unknown;
  /** TODO(接线): 由调用层写入（inline flag 解析器） */
  inlineFlagParse: unknown;
  repoTierFreeze = new TierFreeze();
  hookedMerge = createHookedMergeState();
  /** TODO(接线): 插件基座载荷由插件层定义 */
  pluginBase: unknown;
  epoch = 0;
  systemSpaceServingLogged = false;
  systemAttestationContradicted = false;
  backendReadResetTail: Promise<unknown> = Promise.resolve();
  backgroundWorkTail: Promise<unknown> = Promise.resolve();
  invalidated = createSettingsSignal();
  pluginBaseLoaded = false;
  /** TODO(接线): primer 由调用层写入（invalidateAll 的 retain 分支检查其存在性） */
  primer: unknown;
  lastSeededUserLayer: { path: string; parsed: ParsedSettingsFile } | undefined;
  localStoreProbes = new LocalStoreProbes();
  retained = new Map<string, RetainedLayerRecord>();
  retainedListings = new Map<string, RetainedListingRecord>();

  noteFirstRead(filePath: string, record: unknown): void {
    if (!this.firstReadsChecked && !this.firstReads.has(filePath)) this.firstReads.set(filePath, record);
  }

  noteOwnWrite(filePath: string): void {
    if (!this.firstReadsChecked)
      this.ownWritesBeforeFirstCheck.set(filePath, (this.ownWritesBeforeFirstCheck.get(filePath) ?? 0) + 1);
  }

  withdrawOwnWrite(filePath: string): void {
    const next = (this.ownWritesBeforeFirstCheck.get(filePath) ?? 0) - 1;
    if (next > 0) this.ownWritesBeforeFirstCheck.set(filePath, next);
    else this.ownWritesBeforeFirstCheck.delete(filePath);
  }

  forgetFirstReads({ checkAgain = false }: { checkAgain?: boolean } = {}): void {
    this.firstReads.clear();
    this.ownWritesBeforeFirstCheck.clear();
    if (checkAgain) this.firstReadsChecked = false;
  }

  setPluginBase(pluginBase: unknown): void {
    this.pluginBase = pluginBase;
    this.pluginBaseLoaded = true;
  }

  clearPluginBase(): void {
    this.pluginBase = undefined;
  }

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
    if (options?.userLayer === "retain" && primingDebugEnabled() && this.primer !== undefined) {
      for (const [key, retained] of this.retained) {
        this.parsedFiles.set(key, retained.parsed);
        this.primedFiles.add(key);
      }
      for (const [key, retained] of this.retainedListings) {
        this.folderListings.set(key, retained.names);
      }
    } else {
      this.retained.clear();
      this.retainedListings.clear();
    }
    this.invalidated.emit();
  }

  invalidatePolicyLayer(): void {
    this.mergedSettings = null;
    this.perSource.delete("policySettings");
    this.policy = {};
  }

  onInvalidate(listener: () => void): () => void {
    return this.invalidated.subscribe(listener);
  }

  seedParsedFile(
    filePath: string,
    sourceName: SettingsSourceName,
    parsed: ParsedSettingsFile,
    expectedEpoch: number,
  ): boolean {
    if (expectedEpoch !== this.epoch) return false;
    const existing = this.parsedFiles.get(filePath);
    const unchanged = existing !== undefined && parsedSettingsFileEqualIgnoringOwner(existing, parsed);
    const changed = !unchanged;
    const value = unchanged ? existing! : parsed; // unchanged ⟹ existing 必已定义
    this.parsedFiles.set(filePath, value);
    if (sourceName === "userSettings") this.lastSeededUserLayer = { path: filePath, parsed: value };
    if (changed || this.primedFiles.has(filePath)) this.primedFiles.add(filePath);
    const retained = this.retained.get(filePath);
    if (retained !== undefined) retained.parsed = value;
    if (changed) this.dropDerivedCaches(sourceName);
    return true;
  }

  walkReadDiffers(filePath: string, parsed: ParsedSettingsFile): boolean {
    const existing = this.parsedFiles.get(filePath);
    return existing !== undefined && !this.primedFiles.has(filePath) && !settingsDeepEqual(existing, parsed);
  }

  unseedParsedFile(filePath: string, sourceName: SettingsSourceName, expectedEpoch: number): void {
    if (expectedEpoch !== this.epoch) return;
    this.retained.delete(filePath);
    if (!this.primedFiles.has(filePath) || (sourceName === "policySettings" && this.policyWalks > 0)) return;
    this.primedFiles.delete(filePath);
    this.parsedFiles.delete(filePath);
    this.dropDerivedCaches(sourceName);
  }

  dropDerivedCaches(sourceName: SettingsSourceName): void {
    this.perSource.delete(sourceName);
    this.mergedSettings = null;
    if (sourceName === "policySettings") this.policy = {};
  }

  primedFolderListing(dirPath: string): string[] | undefined {
    return primingDebugEnabled() ? this.folderListings.get(dirPath) : undefined;
  }

  folderListingForPolicyWalk(dirPath: string): string[] | undefined {
    if (!primingDebugEnabled()) return undefined;
    this.policyWalks++;
    const primed = this.folderListings.get(dirPath);
    if (!this.walkedFolders.has(dirPath) || primed !== undefined) this.walkedFolders.set(dirPath, primed ?? null);
    return primed;
  }

  noteWalkListing(dirPath: string, names: string[] | null): void {
    if (!primingDebugEnabled()) return;
    this.walkedFolders.set(dirPath, names);
  }

  get policyWalkCount(): number {
    return this.policyWalks;
  }

  policyInstallVerdict(filePath: string, parsed: ParsedSettingsFile, observedWalks: number): PolicyInstallVerdict {
    const existing = this.parsedFiles.get(filePath);
    if (existing === undefined || parsedSettingsFileEqualIgnoringOwner(existing, parsed)) return "install";
    if (!this.primedFiles.has(filePath)) return "raced";
    if (this.policyWalks === 0) return "install";
    return this.policyWalks > observedWalks ? "raced" : "deferred";
  }

  folderInstallVerdict(dirPath: string, names: string[], observedWalks: number): PolicyInstallVerdict {
    if (!this.walkedFolders.has(dirPath)) return this.hasParsedDropInOutside(dirPath, names) ? "raced" : "install";
    const walked = this.walkedFolders.get(dirPath);
    if (walked !== null && walked !== undefined && settingsDeepEqual(walked, names)) return "install";
    return this.policyWalks > observedWalks ? "raced" : "deferred";
  }

  seedFolderListing(dirPath: string, names: string[], expectedEpoch: number): boolean {
    if (expectedEpoch !== this.epoch) return false;
    const previous = this.folderListings.get(dirPath);
    this.folderListings.set(dirPath, names);
    const retained = this.retainedListings.get(dirPath);
    if (retained !== undefined) retained.names = names;
    if (previous !== undefined && !settingsDeepEqual(previous, names)) this.dropDerivedCaches("policySettings");
    return true;
  }

  walkReadManagedFileIn(filePath: string, dirPath: string): boolean {
    for (const [key, parsed] of this.parsedFiles) {
      if (
        !key.includes("\x00") &&
        !this.primedFiles.has(key) &&
        (parsed.settings !== null || parsed.errors.length > 0) &&
        (key === filePath || path.dirname(key) === dirPath)
      ) {
        return true;
      }
    }
    return false;
  }

  walkRead(filePath: string): boolean {
    return this.parsedFiles.has(filePath) && !this.primedFiles.has(filePath);
  }

  hasParsedDropInOutside(dirPath: string, excludedNames: string[]): boolean {
    for (const key of this.parsedFiles.keys()) {
      if (
        !key.includes("\x00") &&
        !this.primedFiles.has(key) &&
        path.dirname(key) === dirPath &&
        !excludedNames.includes(path.basename(key))
      ) {
        return true;
      }
    }
    return false;
  }

  clearFolderListing(dirPath: string, expectedEpoch: number): void {
    if (expectedEpoch !== this.epoch) return;
    this.retainedListings.delete(dirPath);
    if (!this.folderListings.has(dirPath) || this.walkedFolders.has(dirPath)) return;
    this.folderListings.delete(dirPath);
    this.dropDerivedCaches("policySettings");
  }

  retainLayer(filePath: string, parsed: ParsedSettingsFile): () => void {
    const existing = this.parsedFiles.get(filePath);
    const record: RetainedLayerRecord = {
      parsed: existing !== undefined && parsedSettingsFileEqualIgnoringOwner(existing, parsed) ? existing : parsed,
    };
    this.retained.set(filePath, record);
    return () => {
      if (this.retained.get(filePath) === record) this.retained.delete(filePath);
    };
  }

  dropRetainedLayer(filePath: string): void {
    this.retained.delete(filePath);
  }

  retainFolderListing(dirPath: string, names: string[]): () => void {
    const record: RetainedListingRecord = { names };
    this.retainedListings.set(dirPath, record);
    return () => {
      if (this.retainedListings.get(dirPath) === record) this.retainedListings.delete(dirPath);
    };
  }
}

/* ------------------------------------------------------------------ */
/* woe → LocalStoreProbes（1430-1455）                                 */
/* ------------------------------------------------------------------ */

/** woe → LocalStoreProbes：canonical root 属主 uid 与 real home dir 的探测缓存 */
export class LocalStoreProbes {
  /** root 路径 → 属主 uid 列表。TODO(接线): 值形状（uid 数组）为推断 */
  ownerUidsByRoot = new Map<string, number[]>();
  realHomeDir: string | undefined;

  canonicalRootOwnerUids(root: string, probe: (root: string) => number[]): number[] {
    const cached = this.ownerUidsByRoot.get(root);
    if (cached !== undefined) return cached;
    const computed = probe(root);
    this.ownerUidsByRoot.set(root, computed);
    return computed;
  }

  hasCanonicalRootOwnerUids(root: string): boolean {
    return this.ownerUidsByRoot.has(root);
  }

  primeCanonicalRootOwnerUids(root: string, ownerUids: number[]): boolean {
    if (this.ownerUidsByRoot.has(root)) return false;
    this.ownerUidsByRoot.set(root, ownerUids);
    return true;
  }

  clearCanonicalRootOwnerUids(): void {
    this.ownerUidsByRoot.clear();
  }

  normalizedRealHomeDir(probe: () => string): string {
    this.realHomeDir ??= probe();
    return this.realHomeDir;
  }

  clearNormalizedRealHomeDir(): void {
    this.realHomeDir = undefined;
  }
}

/* ------------------------------------------------------------------ */
/* y2 → parsedSettingsFileEqualIgnoringOwner（1456-1458）               */
/* ------------------------------------------------------------------ */

/** y2 → parsedSettingsFileEqualIgnoringOwner：剥离 fileOwner 后的深比较 */
function parsedSettingsFileEqualIgnoringOwner(left: ParsedSettingsFile, right: ParsedSettingsFile): boolean {
  return settingsDeepEqual({ ...left, fileOwner: undefined }, { ...right, fileOwner: undefined });
}

/* ------------------------------------------------------------------ */
/* Coe → 模块初始化（1460-1466）                                        */
/* ------------------------------------------------------------------ */

/**
 * Coe 模块初始化的还原：
 *   Xa();        —— wh/lt 原语模块依赖（此处以注入点代替，不 import 其他批次文件）
 *   yoe(); Eoe();—— 空占位钩子 [还原省略]（无副作用）
 *   pw = require("path"); —— 已改为顶部 import path
 *   Ynt = new lt(() => new voe()); —— 即下行 settingsStateContainer
 */
export interface PerHostSettingsStateSource {
  of(host: object): SettingsState;
}

/** Ynt → settingsStateContainer：per-host 的全局 SettingsState 容器 */
export const settingsStateContainer: PerHostSettingsStateSource = new PerHostStateContainer(
  () => new SettingsState(),
);
