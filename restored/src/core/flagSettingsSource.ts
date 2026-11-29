/**
 * flagSettingsSource —— --settings 标志设置源 + 内联插件/URL 配置 + 模型字符串缓存 + 诊断。
 *
 * 来源（bundle.pretty.js，只读还原）：
 *   - [4130-4218]  标志设置源           Q2 → FlagSettingsSource（含 Qoe 默认源序）
 *   - [4230-4346]  内联插件/URL 配置    eH → ExtensionsConfig
 *   - [4347-4375]  模型字符串缓存       tH → ModelStringsCache
 *   - [4376-4413]  诊断                 nH → Diagnostics（error log ≤100、slow ops 10s TTL、devBar 60s TTL）
 *   - [4414-4416]  tie 模块（eie 共享空数组初始化）
 *   - [4127-4129]  Joe 模块 init（仅 Xa() 装配调用，属其他 Phase-1 批次 → TODO(接线)）
 *
 * 原始压缩符号 → 新命名对照：
 *   Q2   → FlagSettingsSource
 *   Qoe  → defaultAllowedSettingSources
 *   eH   → ExtensionsConfig（#m 私有过滤方法 → filterAttestedOfficialPlugins）
 *   tH   → ModelStringsCache
 *   nH   → Diagnostics
 *   eie  → EMPTY_SLOW_OPERATIONS（tie 模块共享空数组）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 设置源默认顺序 ["userSettings","projectSettings","localSettings","flagSettings","policySettings"]
 *   - allowedSettingSourcesWithoutRepoDirSources 过滤掉 "projectSettings" 与 "localSettings"
 *   - recordError 环形上限 100 条（超限 shift）
 *   - slowOperations 仅保留 10000ms 内的记录（recordSlowOperation 在本 build 为 no-op）
 *   - devBarAlert 60000ms 过期（recordDevBarAlert 在本 build 为 no-op）
 */

/** 设置源名称（Qoe 数组的元素域）。 */
export type SettingSourceName =
  | "userSettings"
  | "projectSettings"
  | "localSettings"
  | "flagSettings"
  | "policySettings";

/**
 * `Qoe`（@4215-4217）：默认设置源顺序（每次调用返回新数组，与原实现一致）。
 */
export function defaultAllowedSettingSources(): SettingSourceName[] {
  return ["userSettings", "projectSettings", "localSettings", "flagSettings", "policySettings"];
}

/** `flagSettingsInline`（--settings 内联 JSON 的解析产物，跨批次类型，按原样透传）。 */
// TODO(接线): 原 bundle 由设置解析模块给出精确类型。
export type InlineSettings = unknown;

/** 同步插件目录的证明记录（`syncedPluginAttestation` 的值）。 */
export interface SyncedPluginAttestation {
  pluginName: string;
  marketplace: string;
  // [还原省略] 其余证明字段按原样透传（attestation payload 由插件模块写入）。
  [key: string]: unknown;
}

/**
 * `Q2`（@4130-4213）：--settings 路径/内联/期望内容/父进程托管设置的状态袋。
 */
export class FlagSettingsSource {
  #e: string | undefined = undefined; // flagSettingsPath
  #t: string[] = []; // flagAgentsFilePaths
  #n: string[] = []; // flagMcpConfigFilePaths
  #i: unknown = undefined; // flagSettingsExpectedContent
  #s: unknown = undefined; // flagSettingsFilePinnedContent
  #c: InlineSettings | null = null; // flagSettingsInline
  #o: unknown = null; // parentManagedSettings
  #d = false; // parentManagedSettingsInvalid
  #u: unknown = null; // parentOrganizationSettings
  #l: SettingSourceName[] = defaultAllowedSettingSources(); // allowedSettingSources
  #r: { of: SettingSourceName[]; result: SettingSourceName[] } | null = null; // 无 repo 目录源的记忆
  #p = false; // useCoworkPlugins

  flagSettingsPath(): string | undefined {
    return this.#e;
  }

  replaceFlagSettingsPath(value: string | undefined): void {
    this.#e = value;
  }

  flagAgentsFilePaths(): string[] {
    return this.#t;
  }

  replaceFlagAgentsFilePaths(value: string[]): void {
    this.#t = value;
  }

  flagMcpConfigFilePaths(): string[] {
    return this.#n;
  }

  replaceFlagMcpConfigFilePaths(value: string[]): void {
    this.#n = value;
  }

  flagSettingsExpectedContent(): unknown {
    return this.#i;
  }

  replaceFlagSettingsExpectedContent(value: unknown): void {
    this.#i = value;
  }

  flagSettingsFilePinnedContent(): unknown {
    return this.#s;
  }

  replaceFlagSettingsFilePinnedContent(value: unknown): void {
    this.#s = value;
  }

  flagSettingsInline(): InlineSettings | null {
    return this.#c;
  }

  replaceFlagSettingsInline(value: InlineSettings | null): void {
    this.#c = value;
  }

  parentManagedSettings(): unknown {
    return this.#o;
  }

  /** 同时记录父组织设置（默认 null）。 */
  replaceParentManagedSettings(value: unknown, parentOrganizationSettings: unknown = null): void {
    this.#o = value;
    this.#u = parentOrganizationSettings;
  }

  parentManagedSettingsInvalid(): boolean {
    return this.#d;
  }

  replaceParentManagedSettingsInvalid(value: boolean): void {
    this.#d = value;
  }

  parentOrganizationSettings(): unknown {
    return this.#u;
  }

  allowedSettingSources(): SettingSourceName[] {
    return this.#l;
  }

  replaceAllowedSettingSources(value: SettingSourceName[]): void {
    this.#l = value;
  }

  /**
   * 过滤掉 repo 目录级设置源；结果按输入数组记忆（同数组复用上次过滤结果）。
   */
  allowedSettingSourcesWithoutRepoDirSources(): SettingSourceName[] {
    const sources = this.#l;
    let memo = this.#r;
    if (!memo || memo.of !== sources) {
      memo = {
        of: sources,
        result: sources.filter(
          (source) => source !== "projectSettings" && source !== "localSettings",
        ),
      };
      this.#r = memo;
    }
    return memo.result;
  }

  useCoworkPlugins(): boolean {
    return this.#p;
  }

  replaceUseCoworkPlugins(value: boolean): void {
    this.#p = value;
  }

  reset(): void {
    this.#e = undefined;
    this.#t = [];
    this.#n = [];
    this.#i = undefined;
    this.#s = undefined;
    this.#c = null;
    this.#o = null;
    this.#d = false;
    this.#u = null;
    this.#l = defaultAllowedSettingSources();
    this.#r = null;
    this.#p = false;
  }
}

/** 内联插件描述（`inlinePlugins` 元素，跨批次类型，按原样透传）。 */
// TODO(接线): 原 bundle 由插件清单解析模块给出精确类型。
export type InlinePlugin = unknown;

/** 允许的渠道描述（`allowedChannels` 元素，跨批次类型，按原样透传）。 */
// TODO(接线): 原 bundle 由渠道配置模块给出精确类型。
export type AllowedChannel = unknown;

/**
 * `eH`（@4230-4346）：内联插件 / 插件 URL / 同步插件目录与证明 / ClaudeMd 附加目录 /
 * 渠道 / 技能白名单 / chrome 标志覆盖 / teammate agent 的会话级配置袋。
 */
export class ExtensionsConfig {
  #e: InlinePlugin[] = []; // inlinePlugins
  #t: InlinePlugin[] = []; // inlinePluginsNoMcp
  #n: string[] = []; // inlinePluginUrls
  #i: string[] | undefined = undefined; // syncedPluginDirs（未注册时 undefined）
  #s = new Map<string, SyncedPluginAttestation>(); // dir → attestation
  #c = new Map<string, unknown>(); // dir → rowId
  #o = new Map<string, string>(); // pluginId@pluginName → attested marketplace
  #d: string[] = []; // additionalDirectoriesForClaudeMd
  #u: unknown = undefined; // claudeMdAdditionalDirectoriesAsked
  #l: AllowedChannel[] = []; // allowedChannels
  #r = false; // hasDevChannels
  #p: unknown = undefined; // sessionSkillAllowlist
  #f: unknown = undefined; // chromeFlagOverride
  #a: string | undefined = undefined; // teammateAgentId

  inlinePlugins(): InlinePlugin[] {
    return this.#e;
  }

  replaceInlinePlugins(value: InlinePlugin[]): void {
    this.#e = value;
  }

  inlinePluginsNoMcp(): InlinePlugin[] {
    return this.#t;
  }

  replaceInlinePluginsNoMcp(value: InlinePlugin[]): void {
    this.#t = value;
  }

  inlinePluginUrls(): string[] {
    return this.#n;
  }

  replaceInlinePluginUrls(value: string[]): void {
    this.#n = value;
  }

  /** 未注册时返回 []（与原实现一致，不区分空注册）。 */
  syncedPluginDirs(): string[] {
    return this.#i ?? [];
  }

  syncedPluginDirsRegistered(): boolean {
    return this.#i !== undefined;
  }

  syncedPluginAttestation(dir: string): SyncedPluginAttestation | undefined {
    return this.#s.get(dir);
  }

  syncedPluginRowId(dir: string): unknown {
    return this.#c.get(dir);
  }

  /** 注册目录同时按新证明集合重过滤已认证官方插件映射。 */
  replaceSyncedPluginDirs(
    dirs: string[],
    attestations: Map<string, SyncedPluginAttestation> = new Map(),
    rowIds: Map<string, unknown> = new Map(),
  ): void {
    this.#i = dirs;
    this.#s = attestations;
    this.#c = rowIds;
    this.#o = this.#filterAttestedOfficialPlugins(this.#o);
  }

  clearSyncedPluginDirs(): void {
    this.#i = undefined;
    this.#s = new Map();
    this.#c = new Map();
    this.#o = new Map();
  }

  attestedOfficialPluginMarketplace(pluginKey: string): string | undefined {
    return this.#o.get(pluginKey);
  }

  replaceAttestedOfficialPluginIds(value: Map<string, string>): void {
    this.#o = this.#filterAttestedOfficialPlugins(value);
  }

  /**
   * `#m`：仅保留与当前同步插件证明匹配的官方插件条目。
   * 匹配键：证明侧 `${pluginName}@${marketplace}`；输入键 `name` 截到最后一个 `@` 前缀后拼上值（marketplace）。
   */
  #filterAttestedOfficialPlugins(input: Map<string, string>): Map<string, string> {
    const attestedKeys = new Set(
      [...this.#s.values()].map((attestation) => `${attestation.pluginName}@${attestation.marketplace}`),
    );
    return new Map(
      [...input].filter(([name, marketplace]) => {
        const key = `${name.slice(0, name.lastIndexOf("@"))}@${marketplace}`;
        return attestedKeys.has(key);
      }),
    );
  }

  additionalDirectoriesForClaudeMd(): string[] {
    return this.#d;
  }

  replaceAdditionalDirectoriesForClaudeMd(value: string[]): void {
    this.#d = value;
  }

  claudeMdAdditionalDirectoriesAsked(): unknown {
    return this.#u;
  }

  askClaudeMdAdditionalDirectories(value: unknown): void {
    this.#u = value;
  }

  allowedChannels(): AllowedChannel[] {
    return this.#l;
  }

  replaceAllowedChannels(value: AllowedChannel[]): void {
    this.#l = value;
  }

  hasDevChannels(): boolean {
    return this.#r;
  }

  replaceHasDevChannels(value: boolean): void {
    this.#r = value;
  }

  sessionSkillAllowlist(): unknown {
    return this.#p;
  }

  replaceSessionSkillAllowlist(value: unknown): void {
    this.#p = value;
  }

  chromeFlagOverride(): unknown {
    return this.#f;
  }

  replaceChromeFlagOverride(value: unknown): void {
    this.#f = value;
  }

  teammateAgentId(): string | undefined {
    return this.#a;
  }

  replaceTeammateAgentId(value: string | undefined): void {
    this.#a = value;
  }

  reset(): void {
    this.#e = [];
    this.#t = [];
    this.#n = [];
    this.clearSyncedPluginDirs();
    this.#d = [];
    this.#u = undefined;
    this.#l = [];
    this.#r = false;
    this.#p = undefined;
    this.#f = undefined;
    this.#a = undefined;
  }
}

/** 模型字符串集（`modelStrings`，跨批次类型，按原样透传）。 */
// TODO(接线): 原 bundle 由模型名归一化模块给出精确类型。
export type ModelStrings = unknown;

/** 管理端 3P steering 快照（跨批次类型，按原样透传）。 */
// TODO(接线): 原 bundle 由 admin steering 模块给出精确类型。
export type Admin3PSteeringSnapshot = unknown;

/**
 * `tH`（@4347-4375）：模型字符串缓存 + 管理 3P steering 快照 + 被探针驳斥的文档默认值。
 */
export class ModelStringsCache {
  #e: ModelStrings | null = null;
  #t: Admin3PSteeringSnapshot | null = null;
  #n = new Set<string>();

  modelStrings(): ModelStrings | null {
    return this.#e;
  }

  replaceModelStrings(value: ModelStrings | null): void {
    this.#e = value;
  }

  invalidate(): void {
    this.#e = null;
    this.#n = new Set();
  }

  admin3PSteeringSnapshot(): Admin3PSteeringSnapshot | null {
    return this.#t;
  }

  recordAdmin3PSteeringSnapshot(value: Admin3PSteeringSnapshot): void {
    this.#t = value;
  }

  probeRefutedDocumentDefaults(): Set<string> {
    return this.#n;
  }

  recordProbeRefutedDocumentDefault(value: string): void {
    this.#n.add(value);
  }

  reset(): void {
    this.#e = null;
    this.#t = null;
    this.#n = new Set();
  }
}

/** 诊断错误记录（`recordError` 的入参，跨批次类型，按原样透传）。 */
// TODO(接线): 原 bundle 由错误序列化模块给出精确类型。
export type ErrorLogEntry = unknown;

/** 慢操作记录（时间戳毫秒；其余字段由打点侧透传）。 */
export interface SlowOperationRecord {
  timestamp: number;
  [key: string]: unknown;
}

/** devBar 告警记录（时间戳毫秒；其余字段由打点侧透传）。 */
export interface DevBarAlertRecord {
  timestamp: number;
  [key: string]: unknown;
}

/**
 * `eie`（tie 模块@4415）：slowOperations 为空时返回的共享空数组（按引用返回）。
 */
export const EMPTY_SLOW_OPERATIONS: SlowOperationRecord[] = [];

/**
 * `nH`（@4376-4413）：进程内诊断袋。
 * errorLog 环形上限 100；slowOperations 10000ms TTL；devBarAlert 60000ms TTL。
 * 注意：本 build 中 recordSlowOperation 与 recordDevBarAlert 均为 no-op（忠实保留）。
 */
export class Diagnostics {
  #e: ErrorLogEntry[] = [];
  #t: SlowOperationRecord[] = [];
  #n: DevBarAlertRecord | undefined = undefined;

  errorLog(): ErrorLogEntry[] {
    return this.#e;
  }

  /** 超过 100 条时丢弃最旧记录（shift）。 */
  recordError(error: ErrorLogEntry): void {
    if (this.#e.length >= 100) this.#e.shift();
    this.#e.push(error);
  }

  /** 本 build 为 no-op（原始：`recordSlowOperation(e, t) { return; }`）。 */
  recordSlowOperation(_operation: unknown, _timestamp: number): void {
    return;
  }

  /**
   * 仅返回 10000ms 内的慢操作；为空或全部过期时返回共享空数组。
   */
  slowOperations(): SlowOperationRecord[] {
    if (this.#t.length === 0) return EMPTY_SLOW_OPERATIONS;
    const now = Date.now();
    if (this.#t.some((record) => now - record.timestamp >= 10000)) {
      this.#t = this.#t.filter((record) => now - record.timestamp < 10000);
      if (this.#t.length === 0) return EMPTY_SLOW_OPERATIONS;
    }
    return this.#t;
  }

  /** 本 build 为 no-op（原始：`recordDevBarAlert(e) { return; }`）。 */
  recordDevBarAlert(_alert: unknown): void {
    return;
  }

  /** 告警 60000ms 过期：过期时清除并返回 undefined。 */
  devBarAlert(): DevBarAlertRecord | undefined {
    const alert = this.#n;
    if (alert && Date.now() - alert.timestamp >= 60000) {
      this.#n = undefined;
      return;
    }
    return alert;
  }

  reset(): void {
    this.#e = [];
    this.#t = [];
    this.#n = undefined;
  }
}
