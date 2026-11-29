/**
 * launchFlags —— CLI 启动 flag 设置路径 / inline plugins / 模型字符串缓存（1:1 还原）。
 *
 * 来源：vendor/bundle.pretty.js [70623-70868]（只读还原）。
 *
 * 范围归属说明：本文件覆盖 CUe/YIe/xUe/AUe；ZIe/TUe（诊断）起归 credentialSlots.ts。
 * 这四个类是内嵌 CLI 的第二份平行副本（第一份见 src/core/settingsState.ts 等）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   CUe  → FlagSettingsState           （flag 设置路径/内容/来源管道状态袋）
 *   YIe  → defaultAllowedSettingSources（默认设置来源顺序，5 项逐字）
 *   xUe  → ExtensionsConfigState       （inline plugins/同步插件目录/渠道白名单状态袋）
 *   AUe  → ModelStringsCacheState      （模型字符串缓存 + admin 3P steering 快照 +
 *                                       文档默认探测否决集）
 *
 * 私有字段对照：
 *   CUe: #e→#flagSettingsPath          #t→#flagAgentsFilePaths     #n→#flagMcpConfigFilePaths
 *        #i→#flagSettingsExpectedContent #s→#flagSettingsFilePinnedContent
 *        #c→#flagSettingsInline        #o→#parentManagedSettings   #d→#parentManagedSettingsInvalid
 *        #u→#parentOrganizationSettings #l→#allowedSettingSources
 *        #r→#withoutRepoDirSourcesMemo #p→#useCoworkPlugins
 *   xUe: #e→#inlinePlugins             #t→#inlinePluginsNoMcp      #n→#inlinePluginUrls
 *        #i→#syncedPluginDirs          #s→#syncedPluginAttestations #c→#syncedPluginRowIds
 *        #o→#attestedOfficialPlugins   #d→#additionalDirectoriesForClaudeMd
 *        #u→#claudeMdAdditionalDirectoriesAsked #l→#allowedChannels
 *        #r→#hasDevChannels            #p→#sessionSkillAllowlist   #f→#chromeFlagOverride
 *        #a→#teammateAgentId
 *   AUe: #e→#modelStrings              #t→#admin3PSteeringSnapshot #n→#probeRefutedDocumentDefaults
 *
 * 可观察契约（逐字一致）：
 *   - YIe：["userSettings", "projectSettings", "localSettings", "flagSettings", "policySettings"]
 *   - allowedSettingSourcesWithoutRepoDirSources：按数组引用同一性记忆化（#r.of !== e），
 *     剔除 "projectSettings" 与 "localSettings"
 *   - syncedPluginDirs()：未注册时返回 []（#i ?? []）；registered 与否按 #i 是否 undefined
 *   - attestedOfficialPlugins 过滤：键 `${name.slice(0, name.lastIndexOf("@"))}@${marketplace}`
 *     需命中同步插件证明集
 */

/* ------------------------------------------------------------------ */
/* CUe / YIe（@70623-70721）flag 设置路径                                 */
/* ------------------------------------------------------------------ */

/** 设置来源（allowedSettingSources 载荷，逐字字符串）。 */
export type SettingSource = "userSettings" | "projectSettings" | "localSettings" | "flagSettings" | "policySettings";

/** 同步插件证明载荷（pluginName/marketplace 被 #m 过滤消费）。 */
export interface SyncedPluginAttestation {
  pluginName: string;
  marketplace: string;
}

/** CUe → FlagSettingsState（@70623-70705）：flag 设置管道状态袋。 */
export class FlagSettingsState {
  #flagSettingsPath: string | undefined = undefined;
  #flagAgentsFilePaths: string[] = [];
  #flagMcpConfigFilePaths: string[] = [];
  #flagSettingsExpectedContent: string | undefined = undefined;
  #flagSettingsFilePinnedContent: string | undefined = undefined;
  #flagSettingsInline: unknown = null;
  #parentManagedSettings: unknown = null;
  #parentManagedSettingsInvalid = false;
  #parentOrganizationSettings: unknown = null;
  #allowedSettingSources: SettingSource[] = defaultAllowedSettingSources();
  #withoutRepoDirSourcesMemo: { of: SettingSource[]; result: SettingSource[] } | null = null;
  #useCoworkPlugins = false;

  flagSettingsPath(): string | undefined {
    return this.#flagSettingsPath;
  }
  replaceFlagSettingsPath(value: string | undefined): void {
    this.#flagSettingsPath = value;
  }
  flagAgentsFilePaths(): string[] {
    return this.#flagAgentsFilePaths;
  }
  replaceFlagAgentsFilePaths(value: string[]): void {
    this.#flagAgentsFilePaths = value;
  }
  flagMcpConfigFilePaths(): string[] {
    return this.#flagMcpConfigFilePaths;
  }
  replaceFlagMcpConfigFilePaths(value: string[]): void {
    this.#flagMcpConfigFilePaths = value;
  }
  flagSettingsExpectedContent(): string | undefined {
    return this.#flagSettingsExpectedContent;
  }
  replaceFlagSettingsExpectedContent(value: string | undefined): void {
    this.#flagSettingsExpectedContent = value;
  }
  flagSettingsFilePinnedContent(): string | undefined {
    return this.#flagSettingsFilePinnedContent;
  }
  replaceFlagSettingsFilePinnedContent(value: string | undefined): void {
    this.#flagSettingsFilePinnedContent = value;
  }
  flagSettingsInline(): unknown {
    return this.#flagSettingsInline;
  }
  replaceFlagSettingsInline(value: unknown): void {
    this.#flagSettingsInline = value;
  }
  parentManagedSettings(): unknown {
    return this.#parentManagedSettings;
  }
  replaceParentManagedSettings(value: unknown, organization: unknown = null): void {
    this.#parentManagedSettings = value;
    this.#parentOrganizationSettings = organization;
  }
  parentManagedSettingsInvalid(): boolean {
    return this.#parentManagedSettingsInvalid;
  }
  replaceParentManagedSettingsInvalid(value: boolean): void {
    this.#parentManagedSettingsInvalid = value;
  }
  parentOrganizationSettings(): unknown {
    return this.#parentOrganizationSettings;
  }
  allowedSettingSources(): SettingSource[] {
    return this.#allowedSettingSources;
  }
  replaceAllowedSettingSources(value: SettingSource[]): void {
    this.#allowedSettingSources = value;
  }
  allowedSettingSourcesWithoutRepoDirSources(): SettingSource[] {
    const sources = this.#allowedSettingSources;
    if (this.#withoutRepoDirSourcesMemo?.of !== sources)
      this.#withoutRepoDirSourcesMemo = {
        of: sources,
        result: sources.filter((source) => source !== "projectSettings" && source !== "localSettings"),
      };
    return this.#withoutRepoDirSourcesMemo.result;
  }
  useCoworkPlugins(): boolean {
    return this.#useCoworkPlugins;
  }
  replaceUseCoworkPlugins(value: boolean): void {
    this.#useCoworkPlugins = value;
  }

  reset(): void {
    this.#flagSettingsPath = undefined;
    this.#flagAgentsFilePaths = [];
    this.#flagMcpConfigFilePaths = [];
    this.#flagSettingsExpectedContent = undefined;
    this.#flagSettingsFilePinnedContent = undefined;
    this.#flagSettingsInline = null;
    this.#parentManagedSettings = null;
    this.#parentManagedSettingsInvalid = false;
    this.#parentOrganizationSettings = null;
    this.#allowedSettingSources = defaultAllowedSettingSources();
    this.#withoutRepoDirSourcesMemo = null;
    this.#useCoworkPlugins = false;
  }
}

/** YIe（@70720-70722）：默认设置来源顺序（逐字 5 项）。 */
export function defaultAllowedSettingSources(): SettingSource[] {
  return ["userSettings", "projectSettings", "localSettings", "flagSettings", "policySettings"];
}

/* ------------------------------------------------------------------ */
/* xUe（@70723-70838）inline plugins / 扩展配置                           */
/* ------------------------------------------------------------------ */

/** inline plugin 载荷（bundle 中类型已擦除）。 */
export type InlinePlugin = unknown;

/** xUe → ExtensionsConfigState（@70723-70838）：扩展/插件配置状态袋。 */
export class ExtensionsConfigState {
  #inlinePlugins: InlinePlugin[] = [];
  #inlinePluginsNoMcp: InlinePlugin[] = [];
  #inlinePluginUrls: string[] = [];
  #syncedPluginDirs: string[] | undefined = undefined;
  #syncedPluginAttestations = new Map<string, SyncedPluginAttestation>();
  #syncedPluginRowIds = new Map<string, unknown>();
  #attestedOfficialPlugins = new Map<string, unknown>();
  #additionalDirectoriesForClaudeMd: string[] = [];
  #claudeMdAdditionalDirectoriesAsked: unknown = undefined;
  #allowedChannels: string[] = [];
  #hasDevChannels = false;
  #sessionSkillAllowlist: unknown = undefined;
  #chromeFlagOverride: unknown = undefined;
  #teammateAgentId: unknown = undefined;

  inlinePlugins(): InlinePlugin[] {
    return this.#inlinePlugins;
  }
  replaceInlinePlugins(value: InlinePlugin[]): void {
    this.#inlinePlugins = value;
  }
  inlinePluginsNoMcp(): InlinePlugin[] {
    return this.#inlinePluginsNoMcp;
  }
  replaceInlinePluginsNoMcp(value: InlinePlugin[]): void {
    this.#inlinePluginsNoMcp = value;
  }
  inlinePluginUrls(): string[] {
    return this.#inlinePluginUrls;
  }
  replaceInlinePluginUrls(value: string[]): void {
    this.#inlinePluginUrls = value;
  }
  syncedPluginDirs(): string[] {
    return this.#syncedPluginDirs ?? [];
  }
  syncedPluginDirsRegistered(): boolean {
    return this.#syncedPluginDirs !== undefined;
  }
  syncedPluginAttestation(dir: string): SyncedPluginAttestation | undefined {
    return this.#syncedPluginAttestations.get(dir);
  }
  syncedPluginRowId(dir: string): unknown | undefined {
    return this.#syncedPluginRowIds.get(dir);
  }
  replaceSyncedPluginDirs(
    dirs: string[],
    attestations: Map<string, SyncedPluginAttestation> = new Map(),
    rowIds: Map<string, unknown> = new Map(),
  ): void {
    this.#syncedPluginDirs = dirs;
    this.#syncedPluginAttestations = attestations;
    this.#syncedPluginRowIds = rowIds;
    this.#attestedOfficialPlugins = filterAttestedOfficialPlugins(this.#attestedOfficialPlugins, this.#syncedPluginAttestations);
  }
  clearSyncedPluginDirs(): void {
    this.#syncedPluginDirs = undefined;
    this.#syncedPluginAttestations = new Map();
    this.#syncedPluginRowIds = new Map();
    this.#attestedOfficialPlugins = new Map();
  }
  attestedOfficialPluginMarketplace(id: string): unknown | undefined {
    return this.#attestedOfficialPlugins.get(id);
  }
  replaceAttestedOfficialPluginIds(entries: Map<string, unknown>): void {
    this.#attestedOfficialPlugins = filterAttestedOfficialPlugins(entries, this.#syncedPluginAttestations);
  }
  additionalDirectoriesForClaudeMd(): string[] {
    return this.#additionalDirectoriesForClaudeMd;
  }
  replaceAdditionalDirectoriesForClaudeMd(value: string[]): void {
    this.#additionalDirectoriesForClaudeMd = value;
  }
  claudeMdAdditionalDirectoriesAsked(): unknown {
    return this.#claudeMdAdditionalDirectoriesAsked;
  }
  askClaudeMdAdditionalDirectories(value: unknown): void {
    this.#claudeMdAdditionalDirectoriesAsked = value;
  }
  allowedChannels(): string[] {
    return this.#allowedChannels;
  }
  replaceAllowedChannels(value: string[]): void {
    this.#allowedChannels = value;
  }
  hasDevChannels(): boolean {
    return this.#hasDevChannels;
  }
  replaceHasDevChannels(value: boolean): void {
    this.#hasDevChannels = value;
  }
  sessionSkillAllowlist(): unknown {
    return this.#sessionSkillAllowlist;
  }
  replaceSessionSkillAllowlist(value: unknown): void {
    this.#sessionSkillAllowlist = value;
  }
  chromeFlagOverride(): unknown {
    return this.#chromeFlagOverride;
  }
  replaceChromeFlagOverride(value: unknown): void {
    this.#chromeFlagOverride = value;
  }
  teammateAgentId(): unknown {
    return this.#teammateAgentId;
  }
  replaceTeammateAgentId(value: unknown): void {
    this.#teammateAgentId = value;
  }

  reset(): void {
    this.#inlinePlugins = [];
    this.#inlinePluginsNoMcp = [];
    this.#inlinePluginUrls = [];
    this.clearSyncedPluginDirs();
    this.#additionalDirectoriesForClaudeMd = [];
    this.#claudeMdAdditionalDirectoriesAsked = undefined;
    this.#allowedChannels = [];
    this.#hasDevChannels = false;
    this.#sessionSkillAllowlist = undefined;
    this.#chromeFlagOverride = undefined;
    this.#teammateAgentId = undefined;
  }
}

/**
 * xUe 的私有 #m：以同步插件证明集过滤官方插件 map —— 键形如 `<name>@<marketplace>`，
 * 仅保留 `name（去最后一个 @ 之后）@value` 与某条证明 `${pluginName}@${marketplace}` 一致的项。
 */
function filterAttestedOfficialPlugins(
  entries: Map<string, unknown>,
  attestations: Map<string, SyncedPluginAttestation>,
): Map<string, unknown> {
  const attestedKeys = new Set([...attestations.values()].map((attestation) => `${attestation.pluginName}@${attestation.marketplace}`));
  return new Map([...entries].filter(([id, marketplace]) => attestedKeys.has(`${id.slice(0, id.lastIndexOf("@"))}@${marketplace}`)));
}

/* ------------------------------------------------------------------ */
/* AUe（@70840-70868）模型字符串缓存                                      */
/* ------------------------------------------------------------------ */

/** AUe → ModelStringsCacheState（@70840-70868）。 */
export class ModelStringsCacheState {
  #modelStrings: unknown = null;
  #admin3PSteeringSnapshot: unknown = null;
  #probeRefutedDocumentDefaults = new Set<unknown>();

  modelStrings(): unknown {
    return this.#modelStrings;
  }
  replaceModelStrings(value: unknown): void {
    this.#modelStrings = value;
  }
  invalidate(): void {
    this.#modelStrings = null;
    this.#probeRefutedDocumentDefaults = new Set();
  }
  admin3PSteeringSnapshot(): unknown {
    return this.#admin3PSteeringSnapshot;
  }
  recordAdmin3PSteeringSnapshot(value: unknown): void {
    this.#admin3PSteeringSnapshot = value;
  }
  probeRefutedDocumentDefaults(): Set<unknown> {
    return this.#probeRefutedDocumentDefaults;
  }
  recordProbeRefutedDocumentDefault(value: unknown): void {
    this.#probeRefutedDocumentDefaults.add(value);
  }

  reset(): void {
    this.#modelStrings = null;
    this.#admin3PSteeringSnapshot = null;
    this.#probeRefutedDocumentDefaults = new Set();
  }
}
