/**
 * extensionState —— 扩展全局状态（原始符号: I6 @56368-56733 + Bt/gu/uL/pS @56734-56747）。
 *
 * 职责：globalState/workspaceState 全部键的读写、权限模式（全局 + 每会话，含防降级与清理）、
 * 会话归档/未读/分组/折叠/过滤、书签 store 门面、旧配置迁移。
 *
 * 命名对照：
 *   I6→ExtensionState  Bt→getSetting  gu→getAttachSettings  uL→isAttachSettingChange
 *   pS→lockEditorGroup  ske→BOOKMARKED_SESSIONS_KEY  AKt→BOOKMARKED_SESSIONS_CAP
 *   oke→SESSION_MODE_TTL_MS  rke→SESSION_MODE_KEEP_LIMIT  vKt→（写入失败即删除谓词）
 *   CKt/xKt→legacy 权限键精确名/前缀  KAe→parseSpinnerVerbs(注入)  $Ae→parseArchiveDays(本地)
 *   oTe→parsePanelTabSessions(本地)  Q3→parseCollapsedSections(本地)  ZD→parseListFilter(本地)
 *   Zue→parseCollapseState(本地)  HAe→sanitizeUnarchiveTimes(本地)  of→isValidSessionKeyInput(复用)
 *   Og→normalizePathNFC(本地简化)  tde→stripWorktreeSuffix(本地，正则照录)
 *
 * 会话模式 store / 书签 store 以接口注入（原 Vx/R6 见 docs/CODEMAP.md 56117-56368 区间）。
 */

import * as os from "os";
import * as vscode from "vscode";
import { MAX_UNREAD_SESSION_KEYS, isValidSessionKeyInput } from "../controller/sessionUiState";

/** 每会话权限模式记录 */
export interface SessionModeRecord {
  mode: string;
  updatedAt: number;
}

/** 会话模式 KV store（原 Vx：globalStorage 下 JSON 文件，带写队列） */
export interface SessionModeStoreLike {
  refresh(): Promise<string[]>;
  refreshOne(id: string): Promise<void>;
  ids(): string[];
  get(id: string): SessionModeRecord | undefined;
  revision(id: string): number | undefined;
  update(
    id: string,
    value: SessionModeUpdateValue | undefined,
    options?: { keepIfRefused?: boolean; orDelete?: (value: SessionModeRecord) => boolean; onlyIfStored?: boolean; removesOnly?: boolean },
  ): Promise<void>;
}

/** 书签 store（原 R6：globalStorage/session-bookmarks/，按项目归属） */
export interface BookmarkStoreLike {
  startSweeps(): vscode.Disposable;
  list(projectKey: string, scope: BookmarkScope): Promise<unknown>;
  update(projectKey: string, sessionId: string, value: unknown, scope: BookmarkScope): Promise<unknown>;
  responses(projectKey: string, uuids: unknown, scope: Pick<BookmarkScope, "transcript">): Promise<unknown>;
  sessionIds(): Promise<Set<string>>;
}

export interface BookmarkScope {
  owns: boolean;
  claim: () => Promise<void>;
  release: () => Promise<void>;
  /** transcript 路径解析（原始 R6 scope.transcript：null=无法确认，undefined=无历史） */
  transcript: () => Promise<string | null | undefined>;
}

/** 注入依赖 */
export interface ExtensionStateDeps {
  /** `Bt`：读 claudeCode.* 配置 */
  getSetting<T>(name: string): T | undefined;
  /** `KAe`：spinnerVerbs 配置解析 */
  parseSpinnerVerbs(value: unknown): unknown;
  /** `Og`：路径归一（NFC + 斜杠统一） */
  normalizeWorkspacePath(path: string): string;
  /** 会话模式 store 工厂（原 Vx 实例） */
  createSessionModeStore(): SessionModeStoreLike;
  /** 书签 store 工厂（原 R6 实例） */
  createBookmarkStore(): BookmarkStoreLike;
}

/** `tde`：剥离 `.claude/worktrees/<name>` 后缀（正则照录 45654） */
const WORKTREE_SUFFIX_RE = /[/\\]\.claude[/\\]worktrees[/\\]([^/\\]+)$/;
export function stripWorktreeSuffix(fsPath: string): string {
  return fsPath.replace(WORKTREE_SUFFIX_RE, "");
}

/** `$Ae`：archiveInactiveSessions 配置 → 天数（未配置/非法返回 undefined） */
export function parseArchiveDays(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  return undefined;
}

/** `oTe`：panelTabSessions 列表清洗 */
export function parsePanelTabSessions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** `Q3`：collapsedPanelSections 字符串数组清洗 */
export function parseCollapsedSections(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** `ZD`：sessionListFilter 字符串清洗 */
export function parseListFilter(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** `Zue`：sessionSectionCollapseState 记录清洗 */
export function parseCollapseState(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, boolean> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === "boolean") out[key] = item;
  }
  return out;
}

/** 会话模式 update 的值类型：完整记录，或（removesOnly 场景下的）时间戳哨兵 */
export type SessionModeUpdateValue = SessionModeRecord | { updatedAt: number };

/** `HAe`：sessionUnarchivedAt 时间表清洗 */
export function sanitizeUnarchiveTimes(value: Record<string, unknown>, now: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, time] of Object.entries(value)) {
    if (typeof time === "number" && Number.isFinite(time)) out[key] = time;
  }
  return out;
}

/** workspaceState 书签键（原始 ske） */
const BOOKMARKED_SESSIONS_KEY = "bookmarkedSessionIds";
/** 书签容量（原始 AKt） */
const BOOKMARKED_SESSIONS_CAP = 50;
/** 每会话模式新鲜度（原始 oke：30 天） */
const SESSION_MODE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** 清理时保留的最新模式数（原始 rke） */
const SESSION_MODE_KEEP_LIMIT = 200;
/** legacy 权限键（原始 CKt 精确名 / xKt 前缀） */
const LEGACY_PERMISSION_MODE_KEY = "permissionMode";
const LEGACY_PERMISSION_MODE_PREFIX = "sessionPermissionMode:";

export class ExtensionState {
  context: vscode.ExtensionContext;
  sessionModeStore: SessionModeStoreLike;
  bookmarkStore: BookmarkStoreLike;
  private deps: ExtensionStateDeps;

  constructor(context: vscode.ExtensionContext, deps: ExtensionStateDeps) {
    this.context = context;
    this.deps = deps;
    // 原始构造：sessionModeStore = Vx(globalStorage/<bKt>)，bookmarkStore = R6(globalStorage/<nke>)
    this.sessionModeStore = deps.createSessionModeStore();
    this.bookmarkStore = deps.createBookmarkStore();
  }

  startBookmarkSweeps(): vscode.Disposable {
    return this.bookmarkStore.startSweeps();
  }

  getSessionBookmarks(projectKey: string, scope?: Partial<BookmarkScope>): Promise<unknown> {
    return this.bookmarkStore.list(projectKey, this.ownedScope(projectKey, scope));
  }

  updateSessionBookmark(projectKey: string, sessionId: string, value: unknown, scope?: Partial<BookmarkScope>): Promise<unknown> {
    return this.bookmarkStore.update(projectKey, sessionId, value, this.ownedScope(projectKey, scope));
  }

  getBookmarkedResponses(projectKey: string, uuids: unknown, scope: Pick<BookmarkScope, "transcript">): Promise<unknown> {
    return this.bookmarkStore.responses(projectKey, uuids, scope);
  }

  /** `ownedScope`：本项目是否持有书签 + 认领/释放回调 + transcript 解析 */
  private ownedScope(projectKey: string, scope?: Partial<BookmarkScope>): BookmarkScope {
    return {
      ...scope,
      owns: this.bookmarkedSessions().includes(projectKey),
      claim: () => this.claimBookmarkedSession(projectKey),
      release: () => this.writeBookmarkedSessions(this.bookmarkedSessions().filter((key) => key !== projectKey)),
      transcript: scope?.transcript ?? (() => Promise.resolve(undefined)),
    };
  }

  bookmarkedSessions(): string[] {
    const stored = this.context.workspaceState.get<string[]>(BOOKMARKED_SESSIONS_KEY);
    return Array.isArray(stored) ? stored.filter((item) => typeof item === "string") : [];
  }

  async writeBookmarkedSessions(value: string[]): Promise<void> {
    await this.context.workspaceState.update(BOOKMARKED_SESSIONS_KEY, value);
  }

  /** `claimBookmarkedSession`：剔除已失效书签后追加本项目（容量 -1） */
  async claimBookmarkedSession(projectKey: string): Promise<void> {
    const knownIds = await this.bookmarkStore.sessionIds().catch(() => undefined);
    const remaining = this.bookmarkedSessions().filter(
      (key) => key !== projectKey && (knownIds === undefined || knownIds.has(key)),
    );
    await this.writeBookmarkedSessions([...remaining.slice(-(BOOKMARKED_SESSIONS_CAP - 1)), projectKey]);
  }

  // -- thinking level ------------------------------------------------------

  getThinkingLevel(): string {
    const level = this.context.globalState.get<string>("thinkingLevel");
    return level ? level : "default_on";
  }

  async setThinkingLevel(level: string): Promise<void> {
    await this.context.globalState.update("thinkingLevel", level);
  }

  // -- permission mode ------------------------------------------------------

  /** `getInitialPermissionMode`：initialPermissionMode（"manual"→"default"）→ globalState 兜底 */
  getInitialPermissionMode(): string | undefined {
    const configured = vscode.workspace.getConfiguration("claudeCode").inspect("initialPermissionMode")?.globalValue as string | undefined;
    const normalized = configured === "manual" ? "default" : configured;
    const stored = this.context.globalState.get<string>("defaultPermissionMode");
    const chosen = normalized || stored;
    if (chosen === "bypassPermissions" && !this.getAllowDangerouslySkipPermissions()) return "default";
    return chosen;
  }

  async setPermissionMode(mode: string): Promise<void> {
    await this.context.globalState.update("defaultPermissionMode", mode);
  }

  getAllowDangerouslySkipPermissions(): boolean {
    return (this.deps.getSetting<boolean>("allowDangerouslySkipPermissions") as boolean) || false;
  }

  getUseCtrlEnterToSend(): boolean {
    return (this.deps.getSetting<boolean>("useCtrlEnterToSend") as boolean) || false;
  }

  getScrollToBottomOnSend(): boolean {
    return this.deps.getSetting<boolean>("scrollToBottomOnSend") ?? true;
  }

  getShowMessageTimestamps(): boolean {
    return this.deps.getSetting<boolean>("showMessageTimestamps") ?? true;
  }

  getFocusView(): boolean {
    return (this.deps.getSetting<boolean>("focusView") as boolean) || false;
  }

  async setFocusView(value: boolean): Promise<void> {
    await vscode.workspace.getConfiguration("claudeCode").update("focusView", value, vscode.ConfigurationTarget.Global);
  }

  getHideOnboarding(): boolean {
    return (this.deps.getSetting<boolean>("hideOnboarding") as boolean) || false;
  }

  getSpellcheckEnabled(): boolean {
    return this.deps.getSetting<boolean>("spellcheck") ?? true;
  }

  getSpellcheckUserWords(): string[] {
    return (this.context.globalState.get<string[]>("spellcheckUserWords") as string[] | undefined) ?? [];
  }

  async setHideOnboarding(value: boolean): Promise<void> {
    await vscode.workspace.getConfiguration("claudeCode").update("hideOnboarding", value, vscode.ConfigurationTarget.Global);
  }

  getSpinnerVerbsConfig(): unknown {
    return this.deps.parseSpinnerVerbs(this.deps.getSetting("spinnerVerbs"));
  }

  getPreferredLocation(): "sidebar" | "panel" {
    if (this.deps.getSetting<string>("preferredLocation") === "sidebar") return "sidebar";
    return "panel";
  }

  async setPreferredLocation(value: "sidebar" | "panel"): Promise<void> {
    await vscode.workspace.getConfiguration("claudeCode").update("preferredLocation", value, vscode.ConfigurationTarget.Global);
  }

  // -- per-session permission modes ----------------------------------------

  /** `getSessionPermissionModes`：按 store 快照装配；缺失/失效条目回落到全局默认 */
  async getSessionPermissionModes(): Promise<Record<string, string>> {
    let refreshed: Set<string> | "all";
    try {
      refreshed = new Set(await this.sessionModeStore.refresh());
    } catch {
      refreshed = "all";
    }
    const result: Record<string, string> = Object.create(null);
    const allowBypass = this.getAllowDangerouslySkipPermissions();
    let fallbackValid: boolean | undefined;
    const fillDefault = (id: string) => {
      if ((fallbackValid ??= isValidMode(this.getInitialPermissionMode())) === false) result[id] = "default";
    };
    for (const id of this.sessionModeStore.ids()) {
      if (refreshed === "all" || refreshed.has(id)) {
        fillDefault(id);
        continue;
      }
      const gated = this.gatedSessionMode(this.sessionModeStore.get(id), allowBypass);
      if (gated !== undefined) result[id] = gated;
    }
    if (refreshed !== "all") for (const id of refreshed) fillDefault(id);
    return result;
  }

  /** `gatedSessionMode`：记录必须合法、未过期、bypass 需允许标志 */
  gatedSessionMode(record: SessionModeRecord | undefined, allowBypass: boolean): string | undefined {
    if (!isValidModeRecord(record)) return undefined;
    if (record.updatedAt < Date.now() - SESSION_MODE_TTL_MS) return undefined;
    if (record.mode === "bypassPermissions" && !allowBypass) return undefined;
    return record.mode;
  }

  async setSessionPermissionMode(sessionId: string, mode: string): Promise<void> {
    await this.writeSessionMode(sessionId, mode);
    await this.pruneSessionPermissionModes(sessionId);
  }

  /** `writeSessionMode`：bypass 之外的模式写失败时保留旧值（keepIfRefused） */
  writeSessionMode(sessionId: string, mode: string, value: SessionModeRecord = { mode, updatedAt: Date.now() }): Promise<void> {
    return this.sessionModeStore.update(sessionId, value, {
      keepIfRefused: mode !== "bypassPermissions",
      orDelete: () => false,
    });
  }

  async clearSessionPermissionMode(sessionId: string): Promise<void> {
    await this.sessionModeStore.update(sessionId, { updatedAt: Date.now() } as SessionModeUpdateValue, {
      orDelete: (value) => !isValidModeRecord(value),
      onlyIfStored: true,
      removesOnly: true,
    });
    await this.pruneSessionPermissionModes(sessionId);
  }

  /**
   * `moveSessionPermissionMode`：把会话 A 的模式迁到会话 B（tab 移动/恢复）。
   * revision 守卫 + 双向比对，避免旧值覆盖新值。
   */
  async moveSessionPermissionMode(fromId: string, toId: string, options: { bypassBarredByHost: boolean }): Promise<void> {
    const gate = (record: SessionModeRecord | undefined): string | undefined => {
      const gated = this.gatedSessionMode(record, this.getAllowDangerouslySkipPermissions());
      return gated === "bypassPermissions" && options.bypassBarredByHost ? undefined : gated;
    };
    const targetRevision = this.sessionModeStore.revision(toId);
    await this.sessionModeStore.refreshOne(fromId);
    if (this.sessionModeStore.revision(toId) !== targetRevision) {
      await this.sessionModeStore.update(fromId, undefined);
      return;
    }
    const source = this.sessionModeStore.get(fromId);
    if (source === undefined) {
      await this.sessionModeStore.update(fromId, undefined);
      return;
    }
    const gatedMode = gate(source);
    if (gatedMode === undefined) {
      await this.sessionModeStore.update(fromId, undefined);
      return;
    }
    const moved: SessionModeRecord = { mode: gatedMode, updatedAt: Date.now() };
    await this.writeSessionMode(toId, gatedMode, moved);
    const sourceAfter = this.sessionModeStore.get(fromId);
    if (sourceAfter === source) {
      await this.sessionModeStore.update(fromId, undefined);
      return;
    }
    if (sourceAfter === undefined) {
      if (this.sessionModeStore.get(toId) === moved) await this.sessionModeStore.update(toId, undefined);
      return;
    }
    if (this.sessionModeStore.get(toId) !== moved) return;
    const remainingGated = gate(sourceAfter);
    await (remainingGated === undefined
      ? this.sessionModeStore.update(toId, undefined)
      : this.writeSessionMode(toId, remainingGated));
    if (this.sessionModeStore.get(fromId) === sourceAfter) {
      await this.sessionModeStore.update(fromId, undefined);
    }
  }

  /** `pruneSessionPermissionModes`：过期/非法清理 + 容量裁剪（保留最新，跳过本次会话） */
  async pruneSessionPermissionModes(currentSessionId: string): Promise<void> {
    const remove = async (id: string) => {
      try {
        await this.sessionModeStore.update(id, undefined);
      } catch {
        // 单个清理失败不影响其余
      }
    };
    let listed: Set<string>;
    try {
      listed = new Set(await this.sessionModeStore.refresh());
    } catch {
      return;
    }
    const staleBefore = Date.now() - SESSION_MODE_TTL_MS;
    const keepers: Array<[string, number]> = [];
    for (const id of this.sessionModeStore.ids()) {
      if (listed.has(id)) continue;
      // JSON 文件存储，历史记录可能不符合当前形状 → 以 unknown 读取再校验
      const record: unknown = this.sessionModeStore.get(id);
      if (isValidModeRecord(record)) {
        // 合法模式：过期才删，否则静默保留
        if (record.updatedAt < staleBefore) await remove(id);
        continue;
      }
      // 形状不合法（P6 失败）或过期 → 删；形状合法但模式值无效且新鲜 → 进容量裁剪名单
      if (!isModeRecordShape(record) || record.updatedAt < staleBefore) {
        await remove(id);
        continue;
      }
      keepers.push([id, record.updatedAt]);
    }
    if (keepers.length > SESSION_MODE_KEEP_LIMIT) {
      keepers.sort((a, b) => b[1] - a[1]);
      for (const [id] of keepers.slice(SESSION_MODE_KEEP_LIMIT)) {
        if (id !== currentSessionId) await remove(id);
      }
    }
  }

  /** `removeLegacySessionPermissionModeKeys`：清掉旧版全局/前缀键 */
  async removeLegacySessionPermissionModeKeys(): Promise<void> {
    const keys = this.context.globalState.keys().filter(
      (key) => key === LEGACY_PERMISSION_MODE_KEY || key.startsWith(LEGACY_PERMISSION_MODE_PREFIX),
    );
    for (const key of keys) await this.context.globalState.update(key, undefined);
  }

  // -- archive / unread ------------------------------------------------------

  getArchivedSessionIds(): string[] {
    return (this.context.globalState.get<string[]>("hiddenSessionIds") as string[] | undefined) ?? [];
  }

  async archiveSession(sessionId: string): Promise<void> {
    await this.archiveSessions([sessionId]);
  }

  async archiveSessions(sessionIds: string[]): Promise<void> {
    const existing = this.getArchivedSessionIds();
    const archived = new Set(existing);
    const additions = sessionIds.filter((id) => !archived.has(id));
    if (additions.length > 0) {
      await this.context.globalState.update("hiddenSessionIds", [...existing, ...new Set(additions)]);
    }
  }

  async unarchiveSession(sessionId: string): Promise<void> {
    await this.unarchiveSessions([sessionId]);
  }

  async unarchiveSessions(sessionIds: string[]): Promise<void> {
    if (sessionIds.length === 0) return;
    const now = Date.now();
    const times = sanitizeUnarchiveTimes(
      (this.context.globalState.get("sessionUnarchivedAt") as Record<string, unknown>) ?? {},
      now,
    );
    for (const id of sessionIds) times[id] = now;
    await this.context.globalState.update("sessionUnarchivedAt", times);
    const archived = this.getArchivedSessionIds();
    const removing = new Set(sessionIds);
    if (archived.some((id) => removing.has(id))) {
      await this.context.globalState.update("hiddenSessionIds", archived.filter((id) => !removing.has(id)));
    }
  }

  getAutoArchiveNoticeShown(): boolean {
    return this.context.globalState.get("autoArchiveNoticeShown") === true;
  }

  async setAutoArchiveNoticeShown(): Promise<void> {
    await this.context.globalState.update("autoArchiveNoticeShown", true);
  }

  getSessionUnarchiveTimes(): Record<string, number> {
    const stored = this.context.globalState.get("sessionUnarchivedAt");
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
    return sanitizeUnarchiveTimes(stored as Record<string, unknown>, Date.now());
  }

  getPanelTabSessions(): string[] {
    return parsePanelTabSessions(this.context.workspaceState.get("panelTabSessions"));
  }

  async setPanelTabSessions(value: string[]): Promise<void> {
    await this.context.workspaceState.update("panelTabSessions", [...value]);
  }

  getAutoArchiveInactiveDays(): number | undefined {
    return parseArchiveDays(this.deps.getSetting("archiveInactiveSessions"));
  }

  // -- session list UI state（按首个工作区根分区） ------------------------------

  sessionGroupsKey(): string {
    return `sessionGroups:${this.sessionListScopeRoot()}`;
  }

  sessionListScopeRoot(): string {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? os.homedir();
    return stripWorktreeSuffix(this.deps.normalizeWorkspacePath(root));
  }

  getSessionGroups(): unknown {
    return this.context.globalState.get(this.sessionGroupsKey());
  }

  getCollapsedPanelSections(): string[] {
    return parseCollapsedSections(this.context.globalState.get("collapsedPanelSections"));
  }

  async setCollapsedPanelSections(value: string[]): Promise<void> {
    await this.context.globalState.update("collapsedPanelSections", parseCollapsedSections(value));
  }

  getSessionListFilter(): string {
    return parseListFilter(this.context.globalState.get("sessionListFilter"));
  }

  async setSessionListFilter(value: string): Promise<void> {
    await this.context.globalState.update("sessionListFilter", value);
  }

  async setSessionGroups(value: unknown): Promise<void> {
    await this.context.globalState.update(this.sessionGroupsKey(), value);
  }

  unreadSessionKeysKey(): string {
    return this.sessionGroupsKey().replace(/^sessionGroups:/, "sessionUnread:");
  }

  getUnreadSessionKeys(): string[] {
    const stored = this.context.globalState.get(this.unreadSessionKeysKey());
    if (!Array.isArray(stored)) return [];
    const seen = new Set<string>();
    for (const item of stored) {
      if (isValidSessionKeyInput(item) && !seen.has(item)) seen.add(item);
    }
    return [...seen].slice(-MAX_UNREAD_SESSION_KEYS);
  }

  async setUnreadSessionKeys(value: string[]): Promise<void> {
    await this.context.globalState.update(this.unreadSessionKeysKey(), value.slice(-MAX_UNREAD_SESSION_KEYS));
  }

  getSessionSectionCollapseState(): Record<string, boolean> {
    return parseCollapseState(this.context.globalState.get(this.sessionSectionCollapseStateKey()));
  }

  async setSessionSectionCollapseState(value: Record<string, boolean>): Promise<void> {
    await this.context.globalState.update(this.sessionSectionCollapseStateKey(), value);
  }

  sessionSectionCollapseStateKey(): string {
    return `sessionSectionCollapseState:${this.sessionListScopeRoot()}`;
  }

  // -- 迁移 ------------------------------------------------------------------

  /** `migrateAllSettings`：activate 早期调用 */
  migrateAllSettings(): void {
    this.migrateOldConfigSettings();
    this.migrateLastClaudeLocation();
    this.removeLegacySessionPermissionModeKeys().catch(() => {});
  }

  /**
   * `clearPersistedPermissionModeForAutoDefaultOnce`：auto 模式引入后清一次旧默认权限，
   * 但用户设置了 claudeProcessWrapper（兼容旧流程）时保留。
   */
  async clearPersistedPermissionModeForAutoDefaultOnce(): Promise<void> {
    if (this.context.globalState.get("permissionModeClearedForAutoDefault")) return;
    if (
      this.deps.getSetting("claudeProcessWrapper") ||
      vscode.workspace.getConfiguration("claude-code").inspect("claudeProcessWrapper")?.globalValue
    ) {
      return;
    }
    if (this.context.globalState.get("defaultPermissionMode") !== undefined) {
      await this.context.globalState.update("defaultPermissionMode", undefined);
    }
    await this.context.globalState.update("permissionModeClearedForAutoDefault", true);
  }

  /** `migrateOldConfigSettings`：claude-code.* → claudeCode.* 全局值迁移（2025-10-24 一次性） */
  migrateOldConfigSettings(): void {
    if (this.context.globalState.get("settingsMigrated20251024")) return;
    const oldConfig = vscode.workspace.getConfiguration("claude-code");
    const newConfig = vscode.workspace.getConfiguration("claudeCode");
    const keys = [
      "environmentVariables",
      "useTerminal",
      "allowDangerouslySkipPermissions",
      "claudeProcessWrapper",
      "respectGitIgnore",
    ];
    for (const key of keys) {
      const globalValue = oldConfig.inspect(key)?.globalValue;
      if (globalValue !== undefined) {
        newConfig.update(key, globalValue, vscode.ConfigurationTarget.Global);
        oldConfig.update(key, undefined, vscode.ConfigurationTarget.Global);
      }
    }
    this.context.globalState.update("settingsMigrated20251024", true);
  }

  /** `migrateLastClaudeLocation`：旧数字枚举 0=sidebar 其余=panel */
  migrateLastClaudeLocation(): void {
    if (this.context.globalState.get("lastClaudeLocationMigrated")) return;
    const lastLocation = this.context.globalState.get<number>("lastClaudeLocation");
    if (lastLocation !== undefined) {
      const location = lastLocation === 0 ? "sidebar" : "panel";
      this.setPreferredLocation(location);
    }
    this.context.globalState.update("lastClaudeLocationMigrated", true);
  }
}

// ---------------------------------------------------------------------------
// 模块级配置帮手（原始 Bt / gu / uL / pS）
// ---------------------------------------------------------------------------

/** `Bt`：读取 claudeCode.* 配置 */
export function getSetting<T>(name: string): T | undefined {
  return vscode.workspace.getConfiguration("claudeCode").get<T>(name);
}

/** `gu`：附加上下文设置（默认都开） */
export function getAttachSettings(): { attachOpenFile: boolean; attachSelection: boolean } {
  const config = vscode.workspace.getConfiguration("claudeCode");
  return { attachOpenFile: config.get<boolean>("attachOpenFile") ?? true, attachSelection: config.get<boolean>("attachSelection") ?? true };
}

/** `uL`：配置变更事件是否涉及附加上下文 */
export function isAttachSettingChange(event: vscode.ConfigurationChangeEvent): boolean {
  return (
    event.affectsConfiguration("claudeCode.attachOpenFile") ||
    event.affectsConfiguration("claudeCode.attachSelection")
  );
}

// `pS` lockEditorGroup 已在 src/extension.ts 还原（避免重复导出冲突），此处保留注释指向。

// -- 内部判定 ---------------------------------------------------------------

/** `P6`：模式记录形状校验（仅形状，不校验模式值域） */
function isModeRecordShape(record: unknown): record is SessionModeRecord {
  if (!record || typeof record !== "object") return false;
  const candidate = record as SessionModeRecord;
  return typeof candidate.mode === "string" && typeof candidate.updatedAt === "number";
}

/** `ike`：合法模式记录（形状 + 模式值域） */
function isValidModeRecord(record: unknown): record is SessionModeRecord {
  return isModeRecordShape(record) && isValidMode(record.mode);
}

/** 全局默认权限模式合法值（与 getInitialPermissionMode 的返回空间一致） */
function isValidMode(mode: string | undefined): boolean {
  return mode === "default" || mode === "acceptEdits" || mode === "plan" || mode === "bypassPermissions" || mode === "dontAsk" || mode === "auto";
}
