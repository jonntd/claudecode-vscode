import * as fsSync from "fs";
import * as path from "path";
import { applyPatch, structuredPatch } from "diff";

export interface FileBaseline {
  existed: boolean;
  content: string;
  lastAiContent?: string;
}

export interface ReviewSnapshot {
  filePath: string;
  existed: boolean;
  content: string;
  baselineAfter: FileBaseline | null;
}

export interface ReviewActionRecord {
  label: string;
  before: ReviewSnapshot[];
  after: ReviewSnapshot[];
}

export interface ReviewHunk {
  index: number;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[];
}

export interface ReviewFsAdapter {
  existsSync(filePath: string): boolean;
  readFileSync(filePath: string): string;
  writeFileSync(filePath: string, content: string): void;
  unlinkSync(filePath: string): void;
  mkdirpSync(dirPath: string): void;
}

export const defaultReviewFs: ReviewFsAdapter = {
  existsSync: (p) => fsSync.existsSync(p),
  readFileSync: (p) => fsSync.readFileSync(p, "utf-8"),
  writeFileSync: (p, content) => fsSync.writeFileSync(p, content, "utf-8"),
  unlinkSync: (p) => fsSync.unlinkSync(p),
  mkdirpSync: (dir) => fsSync.mkdirSync(dir, { recursive: true }),
};

export interface ReviewActionResult {
  success: boolean;
  actionLabel?: string;
  affectedPaths: string[];
  canUndo: boolean;
  canRedo: boolean;
  error?: string;
}

/**
 * 真实文件快照与 Checkpoint 审阅状态机：
 * - 首次编辑某文件前捕获干净基线（跨轮累积，不覆盖），支持一次撤回多轮累积改动；
 * - 每次保留/撤回/单块操作均压入 undo/redo 栈，点错可随时撤销恢复；
 * - 支持与编辑器内 Hunk 级高亮/CodeLens 联动。
 */
export class CheckpointReviewStore {
  /**
   * undo 栈深度上限。每条记录携带 before/after 两份**完整文件全文**,长会话 + 大文件下
   * 无上限会随「操作数 × 文件大小」线性增长;本 store 还是跨会话存活的模块级单例。
   * 超出时丢弃最旧一档 —— 用户仍可撤销最近的操作,与"点错能撤回"的产品意图不冲突。
   */
  private static readonly MAX_UNDO_DEPTH = 50;
  private static readonly BUSY_GUARD_ERROR = "AI 正在执行修改，请等待当前轮次完成后再执行审阅或撤回操作";

  private readonly pendingBaselines = new Map<string, FileBaseline>();
  private readonly undoStack: ReviewActionRecord[] = [];
  private readonly redoStack: ReviewActionRecord[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly fs: ReviewFsAdapter;
  private readonly writeDiskOverride?: (filePath: string, existed: boolean, content: string) => Promise<void>;
  private isBusyGuard?: () => boolean;
  /**
   * 变更类操作的串行链。
   *
   * undo/redo/revertFiles/rejectHunk 都是「同步 pop → await 落盘 → 压对侧栈」三段式,
   * 整体不是原子的。宿主消息泵对 request 不 await(cliBridgeManager handleRequest
   * fire-and-forget),这些请求天然并发:双击撤销会让两个调用各取不同 record 再交错落盘,
   * 一次点击撤掉两步,Redo 以错乱顺序重放 → 文件停在不等于任何一致历史状态的位置。
   * 串行化后两次点击 = 两步撤销依次完整执行,语义确定。
   */
  private opChain: Promise<unknown> = Promise.resolve();
  private activeOpCount = 0;

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    // opChain 恒为 fulfilled 链(下方 run.then 双参都归一),单 handler 即够。
    const run = this.opChain.then(async () => {
      this.activeOpCount++;
      try {
        return await task();
      } finally {
        this.activeOpCount--;
      }
    });
    // 链上的失败不能阻断后续操作者;失败只向本次调用者传播。
    this.opChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  constructor(options?: {
    fs?: ReviewFsAdapter;
    writeDiskOverride?: (filePath: string, existed: boolean, content: string) => Promise<void>;
    isBusy?: () => boolean;
  }) {
    this.fs = options?.fs ?? defaultReviewFs;
    this.writeDiskOverride = options?.writeDiskOverride;
    this.isBusyGuard = options?.isBusy;
  }

  /** 注册活跃忙碌守卫：AI 正在执行写入时拦截审阅与撤回，防止文件系统级 TOCTOU 覆盖或丢基线。 */
  setBusyGuard(guard: (() => boolean) | undefined): void {
    this.isBusyGuard = guard;
  }

  /** 仅当当前守卫仍为自己时解除，避免旧实例 shutdown 误清后续实例的守卫。 */
  clearBusyGuard(guard: () => boolean): void {
    if (this.isBusyGuard === guard) this.isBusyGuard = undefined;
  }

  private isBusyNow(): boolean {
    try {
      return this.isBusyGuard?.() === true;
    } catch {
      return false;
    }
  }

  onDidChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** 压入 undo 栈并维持深度上限(超出丢最旧)。所有入栈点都走这里,避免漏裁剪。 */
  private pushUndo(record: ReviewActionRecord): void {
    this.undoStack.push(record);
    while (this.undoStack.length > CheckpointReviewStore.MAX_UNDO_DEPTH) this.undoStack.shift();
  }

  private emitChange(): void {
    for (const l of this.listeners) {
      try {
        l();
      } catch {
        // ignore listener errors
      }
    }
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  getPendingCount(): number {
    return this.pendingBaselines.size;
  }

  listPendingFiles(): string[] {
    return [...this.pendingBaselines.keys()];
  }

  getBaseline(filePath: string): FileBaseline | undefined {
    return this.pendingBaselines.get(filePath);
  }

  hasPendingReview(filePath: string): boolean {
    return this.pendingBaselines.has(filePath);
  }

  private readSnapshot(filePath: string, baselineAfter: FileBaseline | null): ReviewSnapshot {
    if (this.fs.existsSync(filePath)) {
      return {
        filePath,
        existed: true,
        content: this.fs.readFileSync(filePath),
        baselineAfter,
      };
    }
    return {
      filePath,
      existed: false,
      content: "",
      baselineAfter,
    };
  }

  private async applySnapshotToDisk(snap: ReviewSnapshot): Promise<void> {
    if (this.writeDiskOverride) {
      await this.writeDiskOverride(snap.filePath, snap.existed, snap.content);
      return;
    }
    if (!snap.existed) {
      if (this.fs.existsSync(snap.filePath)) {
        this.fs.unlinkSync(snap.filePath);
      }
      return;
    }
    this.fs.mkdirpSync(path.dirname(snap.filePath));
    this.fs.writeFileSync(snap.filePath, snap.content);
  }

  /**
   * 在 AI 修改文件前调用：仅当该文件尚未有未决基线时记录初始快照，
   * 从而保证同一文件跨多轮对话的编辑会累积对比最初干净基线。
   */
  captureBaselineIfUnset(filePath: string): void {
    if (!filePath || this.pendingBaselines.has(filePath)) return;
    if (this.fs.existsSync(filePath)) {
      try {
        this.pendingBaselines.set(filePath, {
          existed: true,
          content: this.fs.readFileSync(filePath),
        });
        this.emitChange();
      } catch {
        // ignore unreadable file
      }
    } else {
      this.pendingBaselines.set(filePath, {
        existed: false,
        content: "",
      });
      this.emitChange();
    }
  }

  /**
   * 在 AI 工具执行完成后调用：更新当前所有待审阅文件的 lastAiContent，
   * 以便后续识别用户在 AI 之后手动编辑的区域并做保留手动修改的三方合并撤回。
   */
  recordAllPendingAiPostEdits(): void {
    for (const [filePath, base] of this.pendingBaselines.entries()) {
      if (this.fs.existsSync(filePath)) {
        try {
          base.lastAiContent = this.fs.readFileSync(filePath);
        } catch {
          // ignore
        }
      }
    }
  }

  /**
   * 保留（Accept）指定文件：推进基线并记录可撤销快照。
   */
  acceptFiles(filePaths: string[], label = "保留修改"): ReviewActionResult {
    if (this.activeOpCount > 0) {
      return {
        success: false,
        affectedPaths: [],
        canUndo: this.canUndo,
        canRedo: this.canRedo,
        error: "正在执行文件还原操作，请稍候重试",
      };
    }
    if (this.isBusyNow()) {
      return {
        success: false,
        affectedPaths: [],
        canUndo: this.canUndo,
        canRedo: this.canRedo,
        error: CheckpointReviewStore.BUSY_GUARD_ERROR,
      };
    }
    const before: ReviewSnapshot[] = [];
    const after: ReviewSnapshot[] = [];
    const affectedPaths: string[] = [];

    for (const filePath of filePaths) {
      const base = this.pendingBaselines.get(filePath);
      if (!base) continue;
      before.push(this.readSnapshot(filePath, { ...base }));
      this.pendingBaselines.delete(filePath);
      after.push(this.readSnapshot(filePath, null));
      affectedPaths.push(filePath);
    }

    if (affectedPaths.length > 0) {
      this.pushUndo({ label, before, after });
      this.redoStack.length = 0;
      this.emitChange();
    }

    return {
      success: true,
      actionLabel: label,
      affectedPaths,
      canUndo: this.canUndo,
      canRedo: this.canRedo,
    };
  }

  /**
   * 撤回（Revert/Reject）指定文件：优先使用真实基线快照 100% 还原；
   * 若无基线快照则降级调用 fallbackRevert。操作前自动入栈支持撤销。
   */
  async revertFiles(
    filePaths: string[],
    fallbackRevert?: (filePath: string) => Promise<boolean>,
    label = "撤回修改",
  ): Promise<{
    revertedFiles: string[];
    failedFiles: Array<{ filePath: string; error: string }>;
    canUndo: boolean;
    canRedo: boolean;
  }> {
    return this.enqueue(async () => {
      if (this.isBusyNow()) {
        return {
          revertedFiles: [],
          failedFiles: filePaths.map((filePath) => ({
            filePath,
            error: CheckpointReviewStore.BUSY_GUARD_ERROR,
          })),
          canUndo: this.canUndo,
          canRedo: this.canRedo,
        };
      }
      const before: ReviewSnapshot[] = [];
      const after: ReviewSnapshot[] = [];
      const revertedFiles: string[] = [];
      const failedFiles: Array<{ filePath: string; error: string }> = [];

      for (const filePath of filePaths) {
        const base = this.pendingBaselines.get(filePath);
        const beforeSnap = this.readSnapshot(filePath, base ? { ...base } : null);
        try {
          if (base) {
            let targetExisted = base.existed;
            let targetContent = base.content;
            // 若用户在 AI 修改后又手动编辑了该文件，尝试用逆向补丁仅撤回 AI 改动、保留用户手动修改
            if (
              base.existed &&
              base.lastAiContent !== undefined &&
              beforeSnap.existed &&
              beforeSnap.content !== base.lastAiContent
            ) {
              const reversePatch = structuredPatch(
                filePath,
                filePath,
                base.lastAiContent,
                base.content,
                undefined,
                undefined,
                { context: 2 },
              );
              const merged = applyPatch(beforeSnap.content, reversePatch as never, { fuzzFactor: 2 } as never);
              if (typeof merged === "string") {
                targetExisted = true;
                targetContent = merged;
              }
            }
            await this.applySnapshotToDisk({
              filePath,
              existed: targetExisted,
              content: targetContent,
              baselineAfter: null,
            });
            this.pendingBaselines.delete(filePath);
            before.push(beforeSnap);
            after.push(this.readSnapshot(filePath, null));
            revertedFiles.push(filePath);
          } else if (fallbackRevert) {
            const ok = await fallbackRevert(filePath);
            if (ok) {
              before.push(beforeSnap);
              after.push(this.readSnapshot(filePath, null));
              revertedFiles.push(filePath);
            } else {
              failedFiles.push({ filePath, error: "撤回失败" });
            }
          } else {
            failedFiles.push({ filePath, error: "未找到可用快照" });
          }
        } catch (err) {
          failedFiles.push({
            filePath,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      if (revertedFiles.length > 0) {
        this.pushUndo({ label, before, after });
        this.redoStack.length = 0;
        this.emitChange();
      }

      return {
        revertedFiles,
        failedFiles,
        canUndo: this.canUndo,
        canRedo: this.canRedo,
      };
    });
  }

  /**
   * 撤销上一次审阅操作（例如误点「撤回」或「保留」后一键恢复）。
   */
  undo(): Promise<ReviewActionResult> {
    return this.enqueue(async () => {
      if (this.isBusyNow()) {
        return {
          success: false,
          affectedPaths: [],
          canUndo: this.canUndo,
          canRedo: this.canRedo,
          error: CheckpointReviewStore.BUSY_GUARD_ERROR,
        };
      }
      const record = this.undoStack.pop();
      if (!record) {
        return {
          success: false,
          affectedPaths: [],
          canUndo: this.canUndo,
          canRedo: this.canRedo,
          error: "没有可撤销的操作",
        };
      }

      const affectedPaths: string[] = [];
      try {
        for (const snap of record.before) {
          await this.applySnapshotToDisk(snap);
          if (snap.baselineAfter) {
            this.pendingBaselines.set(snap.filePath, { ...snap.baselineAfter });
          } else {
            this.pendingBaselines.delete(snap.filePath);
          }
          affectedPaths.push(snap.filePath);
        }
      } catch (err) {
        this.pushUndo(record);
        throw err;
      }

      this.redoStack.push(record);
      this.emitChange();
      return {
        success: true,
        actionLabel: record.label,
        affectedPaths,
        canUndo: this.canUndo,
        canRedo: this.canRedo,
      };
    });
  }

  /**
   * 重做上一次被撤销的审阅操作。
   */
  redo(): Promise<ReviewActionResult> {
    return this.enqueue(async () => {
      if (this.isBusyNow()) {
        return {
          success: false,
          affectedPaths: [],
          canUndo: this.canUndo,
          canRedo: this.canRedo,
          error: CheckpointReviewStore.BUSY_GUARD_ERROR,
        };
      }
      const record = this.redoStack.pop();
      if (!record) {
        return {
          success: false,
          affectedPaths: [],
          canUndo: this.canUndo,
          canRedo: this.canRedo,
          error: "没有可重做的操作",
        };
      }

      const affectedPaths: string[] = [];
      try {
        for (const snap of record.after) {
          await this.applySnapshotToDisk(snap);
          if (snap.baselineAfter) {
            this.pendingBaselines.set(snap.filePath, { ...snap.baselineAfter });
          } else {
            this.pendingBaselines.delete(snap.filePath);
          }
          affectedPaths.push(snap.filePath);
        }
      } catch (err) {
        this.redoStack.push(record);
        throw err;
      }

      this.pushUndo(record);
      this.emitChange();
      return {
        success: true,
        actionLabel: record.label,
        affectedPaths,
        canUndo: this.canUndo,
        canRedo: this.canRedo,
      };
    });
  }

  /**
   * 计算基线与当前文本之间的 Hunk 列表，供编辑器高亮和 CodeLens 使用。
   */
  computeFileHunks(filePath: string, currentText: string): ReviewHunk[] {
    const base = this.pendingBaselines.get(filePath);
    if (!base) return [];
    const oldText = base.existed ? base.content : "";
    if (oldText === currentText) return [];
    const patch = structuredPatch(filePath, filePath, oldText, currentText, undefined, undefined, {
      context: 2,
    });
    return (patch.hunks ?? []).map((h, index) => ({
      index,
      oldStart: h.oldStart,
      oldLines: h.oldLines,
      newStart: h.newStart,
      newLines: h.newLines,
      lines: h.lines,
    }));
  }

  /**
   * 保留单个 Hunk：将该 Hunk 的变更合并进基线；若基线与当前文本一致，自动清除待审阅状态。
   */
  acceptHunk(filePath: string, currentText: string, hunkIndex: number): ReviewActionResult {
    if (this.activeOpCount > 0) {
      return {
        success: false,
        affectedPaths: [],
        canUndo: this.canUndo,
        canRedo: this.canRedo,
        error: "正在执行文件还原操作，请稍候重试",
      };
    }
    if (this.isBusyNow()) {
      return {
        success: false,
        affectedPaths: [],
        canUndo: this.canUndo,
        canRedo: this.canRedo,
        error: CheckpointReviewStore.BUSY_GUARD_ERROR,
      };
    }
    const base = this.pendingBaselines.get(filePath);
    if (!base) {
      return { success: false, affectedPaths: [], canUndo: this.canUndo, canRedo: this.canRedo, error: "无待审阅基线" };
    }
    const hunks = this.computeFileHunks(filePath, currentText);
    const hunk = hunks[hunkIndex];
    if (!hunk) {
      return { success: false, affectedPaths: [], canUndo: this.canUndo, canRedo: this.canRedo, error: "未找到指定改动块" };
    }

    const beforeSnap = this.readSnapshot(filePath, { ...base });
    const oldText = base.existed ? base.content : "";
    const oldLinesArr = oldText === "" ? [] : oldText.split("\n");
    const newSegment = hunk.lines
      .filter((l) => l.startsWith("+") || l.startsWith(" "))
      .map((l) => l.slice(1));
    const startIdx = Math.max(0, hunk.oldStart - 1);
    const updatedOld = [
      ...oldLinesArr.slice(0, startIdx),
      ...newSegment,
      ...oldLinesArr.slice(startIdx + hunk.oldLines),
    ].join("\n");

    const nextBaseline: FileBaseline | null =
      updatedOld === currentText ? null : { existed: true, content: updatedOld };

    if (nextBaseline) {
      this.pendingBaselines.set(filePath, nextBaseline);
    } else {
      this.pendingBaselines.delete(filePath);
    }

    const afterSnap = this.readSnapshot(filePath, nextBaseline ? { ...nextBaseline } : null);
    this.pushUndo({ label: "保留代码块", before: [beforeSnap], after: [afterSnap] });
    this.redoStack.length = 0;
    this.emitChange();

    return {
      success: true,
      actionLabel: "保留代码块",
      affectedPaths: [filePath],
      canUndo: this.canUndo,
      canRedo: this.canRedo,
    };
  }

  /**
   * 撤回单个 Hunk：把当前文本中的该 Hunk 恢复为基线内容并写回磁盘。
   */
  async rejectHunk(filePath: string, currentText: string, hunkIndex: number): Promise<ReviewActionResult & { nextText?: string }> {
    return this.enqueue(async () => {
      if (this.isBusyNow()) {
        return {
          success: false,
          affectedPaths: [],
          canUndo: this.canUndo,
          canRedo: this.canRedo,
          error: CheckpointReviewStore.BUSY_GUARD_ERROR,
        };
      }
      const base = this.pendingBaselines.get(filePath);
      if (!base) {
        return { success: false, affectedPaths: [], canUndo: this.canUndo, canRedo: this.canRedo, error: "无待审阅基线" };
      }
      const hunks = this.computeFileHunks(filePath, currentText);
      const hunk = hunks[hunkIndex];
      if (!hunk) {
        return { success: false, affectedPaths: [], canUndo: this.canUndo, canRedo: this.canRedo, error: "未找到指定改动块" };
      }

      const beforeSnap: ReviewSnapshot = {
        filePath,
        existed: true,
        content: currentText,
        baselineAfter: { ...base },
      };

      const currentLinesArr = currentText === "" ? [] : currentText.split("\n");
      const oldSegment = hunk.lines
        .filter((l) => l.startsWith("-") || l.startsWith(" "))
        .map((l) => l.slice(1));
      const startIdx = Math.max(0, hunk.newStart - 1);
      const nextText = [
        ...currentLinesArr.slice(0, startIdx),
        ...oldSegment,
        ...currentLinesArr.slice(startIdx + hunk.newLines),
      ].join("\n");

      const stillHasDiff = nextText !== (base.existed ? base.content : "");
      const nextBaseline: FileBaseline | null = stillHasDiff ? { ...base } : null;

      await this.applySnapshotToDisk({
        filePath,
        existed: base.existed || nextText.length > 0,
        content: nextText,
        baselineAfter: nextBaseline,
    });

    if (nextBaseline) {
      this.pendingBaselines.set(filePath, nextBaseline);
    } else {
      this.pendingBaselines.delete(filePath);
    }

    const afterSnap: ReviewSnapshot = {
      filePath,
      existed: base.existed || nextText.length > 0,
      content: nextText,
      baselineAfter: nextBaseline ? { ...nextBaseline } : null,
    };
    this.pushUndo({ label: "撤回代码块", before: [beforeSnap], after: [afterSnap] });
    this.redoStack.length = 0;
    this.emitChange();

    return {
      success: true,
      actionLabel: "撤回代码块",
      affectedPaths: [filePath],
      nextText,
      canUndo: this.canUndo,
      canRedo: this.canRedo,
    };
    });
  }
}

let sharedCheckpointReviewStore: CheckpointReviewStore | undefined;

export function getSharedCheckpointReviewStore(): CheckpointReviewStore {
  if (!sharedCheckpointReviewStore) {
    sharedCheckpointReviewStore = new CheckpointReviewStore();
  }
  return sharedCheckpointReviewStore;
}

export function setSharedCheckpointReviewStore(store: CheckpointReviewStore): void {
  sharedCheckpointReviewStore = store;
}

