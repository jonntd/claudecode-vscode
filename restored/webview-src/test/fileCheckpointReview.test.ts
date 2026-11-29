import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CheckpointReviewStore, type ReviewFsAdapter } from "../../src/diff/fileCheckpointReview";

function createMemoryFs(initial: Record<string, string>): {
  files: Map<string, string>;
  fs: ReviewFsAdapter;
} {
  const files = new Map<string, string>(Object.entries(initial));
  return {
    files,
    fs: {
      existsSync: (p) => files.has(p),
      readFileSync: (p) => {
        const v = files.get(p);
        if (v === undefined) throw new Error(`ENOENT: ${p}`);
        return v;
      },
      writeFileSync: (p, content) => {
        files.set(p, content);
      },
      unlinkSync: (p) => {
        files.delete(p);
      },
      mkdirpSync: () => {},
    },
  };
}

describe("CheckpointReviewStore", () => {
  test("跨轮累积基线：多次修改同一文件后，一次撤回 100% 还原到最初快照且支持 Undo/Redo", async () => {
    const { files, fs } = createMemoryFs({ "/repo/a.ts": "line1\nline2\nline3\n" });
    const store = new CheckpointReviewStore({ fs });

    // 第 1 轮修改前捕获基线
    store.captureBaselineIfUnset("/repo/a.ts");
    files.set("/repo/a.ts", "line1\nline2-v1\nline3\n");

    // 第 2 轮再次修改同一文件（不得覆盖第 1 轮前的干净基线）
    store.captureBaselineIfUnset("/repo/a.ts");
    files.set("/repo/a.ts", "line1\nline2-v2\nline3-v2\n");

    // 新建文件（原本不存在）
    store.captureBaselineIfUnset("/repo/new.ts");
    files.set("/repo/new.ts", "export const x = 1;\n");

    const rev = await store.revertFiles(["/repo/a.ts", "/repo/new.ts"]);
    assert.deepEqual(rev.revertedFiles, ["/repo/a.ts", "/repo/new.ts"]);
    assert.equal(files.get("/repo/a.ts"), "line1\nline2\nline3\n");
    assert.equal(files.has("/repo/new.ts"), false);
    assert.equal(rev.canUndo, true);
    assert.equal(rev.canRedo, false);

    // 点错撤回 -> Undo 恢复两轮累积的修改
    const undone = await store.undo();
    assert.equal(undone.success, true);
    assert.equal(files.get("/repo/a.ts"), "line1\nline2-v2\nline3-v2\n");
    assert.equal(files.get("/repo/new.ts"), "export const x = 1;\n");
    assert.equal(store.hasPendingReview("/repo/a.ts"), true);
    assert.equal(undone.canRedo, true);

    // Redo 再次撤回
    const redone = await store.redo();
    assert.equal(redone.success, true);
    assert.equal(files.get("/repo/a.ts"), "line1\nline2\nline3\n");
    assert.equal(files.has("/repo/new.ts"), false);
  });

  test("单块保留与撤回：acceptHunk / rejectHunk 精确局部生效", async () => {
    const { files, fs } = createMemoryFs({
      "/repo/b.ts": "a\nb\nc\nd\ne\nf\ng\nh\ni\nj\n",
    });
    const store = new CheckpointReviewStore({ fs });
    store.captureBaselineIfUnset("/repo/b.ts");
    files.set("/repo/b.ts", "a\nB_NEW\nc\nd\ne\nf\ng\nh\nI_NEW\nj\n");

    const hunks = store.computeFileHunks("/repo/b.ts", files.get("/repo/b.ts")!);
    assert.equal(hunks.length, 2);

    // 保留第 1 块
    const acc = store.acceptHunk("/repo/b.ts", files.get("/repo/b.ts")!, 0);
    assert.equal(acc.success, true);
    const remain = store.computeFileHunks("/repo/b.ts", files.get("/repo/b.ts")!);
    assert.equal(remain.length, 1);

    // 撤回第 2 块
    const rej = await store.rejectHunk("/repo/b.ts", files.get("/repo/b.ts")!, 0);
    assert.equal(rej.success, true);
    assert.equal(files.get("/repo/b.ts"), "a\nB_NEW\nc\nd\ne\nf\ng\nh\ni\nj\n");
    assert.equal(store.hasPendingReview("/repo/b.ts"), false);
  });

  test("多轮 AI 修改后用户又手动修改其他行：撤回时仅撤回 AI 改动，完整保留用户手动修改", async () => {
    const { files, fs } = createMemoryFs({
      "/repo/c.ts": "line1\nline2\nline3\nline4\nline5\nline6\nline7\nline8\n",
    });
    const store = new CheckpointReviewStore({ fs });

    // AI 第 1 轮修改第 2 行
    store.captureBaselineIfUnset("/repo/c.ts");
    files.set("/repo/c.ts", "line1\nline2_AI_V1\nline3\nline4\nline5\nline6\nline7\nline8\n");
    store.recordAllPendingAiPostEdits();

    // AI 第 2 轮继续修改第 2 行
    store.captureBaselineIfUnset("/repo/c.ts");
    files.set("/repo/c.ts", "line1\nline2_AI_V2\nline3\nline4\nline5\nline6\nline7\nline8\n");
    store.recordAllPendingAiPostEdits();

    // 用户之后手动修改第 7 行
    files.set("/repo/c.ts", "line1\nline2_AI_V2\nline3\nline4\nline5\nline6\nline7_USER_MANUAL\nline8\n");

    const rev = await store.revertFiles(["/repo/c.ts"]);
    assert.deepEqual(rev.revertedFiles, ["/repo/c.ts"]);
    assert.equal(
      files.get("/repo/c.ts"),
      "line1\nline2\nline3\nline4\nline5\nline6\nline7_USER_MANUAL\nline8\n",
    );
  });

  test("新建文件与清空文件单块 acceptHunk / rejectHunk 不产生多余空行", async () => {
    const { files, fs } = createMemoryFs({ "/repo/empty.ts": "line1\nline2" });
    const store = new CheckpointReviewStore({ fs });

    // 1. AI 新建文件并 acceptHunk 唯一改动块 → 应完整匹配并清除待审阅状态
    store.captureBaselineIfUnset("/repo/new.ts");
    files.set("/repo/new.ts", "hello\nworld");
    const accNew = store.acceptHunk("/repo/new.ts", "hello\nworld", 0);
    assert.equal(accNew.success, true);
    assert.equal(store.hasPendingReview("/repo/new.ts"), false);

    // 2. AI 清空已有文件并 rejectHunk → 应精确还原无多余尾部换行
    store.captureBaselineIfUnset("/repo/empty.ts");
    files.set("/repo/empty.ts", "");
    const rejEmpty = await store.rejectHunk("/repo/empty.ts", "", 0);
    assert.equal(rejEmpty.success, true);
    assert.equal(files.get("/repo/empty.ts"), "line1\nline2");
    assert.equal(store.hasPendingReview("/repo/empty.ts"), false);
  });
});
