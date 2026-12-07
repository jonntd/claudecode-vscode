/**
 * 后端单元测试 —— CheckpointReviewStore 忙碌门控（Revert-vs-AI TOCTOU 防护）。
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { CheckpointReviewStore, type ReviewFsAdapter } from "../src/diff/fileCheckpointReview";

function createMemoryFs(initial: Record<string, string>): { files: Map<string, string>; fs: ReviewFsAdapter } {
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

test("AI 忙碌期间拦截 revert/accept/undo/redo/hunk 操作，不改磁盘且不丢基线", async () => {
  const { files, fs } = createMemoryFs({ "/repo/a.ts": "base\nline2\n" });
  let busy = true;
  const store = new CheckpointReviewStore({ fs, isBusy: () => busy });

  store.captureBaselineIfUnset("/repo/a.ts");
  files.set("/repo/a.ts", "ai-edit\nline2\n");

  const rev = await store.revertFiles(["/repo/a.ts"]);
  assert.equal(rev.revertedFiles.length, 0);
  assert.equal(rev.failedFiles.length, 1);
  assert.match(rev.failedFiles[0].error, /AI 正在执行/);
  assert.equal(files.get("/repo/a.ts"), "ai-edit\nline2\n", "磁盘文件不被覆盖");
  assert.equal(store.hasPendingReview("/repo/a.ts"), true, "基线未丢失");

  const acc = store.acceptFiles(["/repo/a.ts"]);
  assert.equal(acc.success, false);
  assert.equal(store.hasPendingReview("/repo/a.ts"), true);

  const accHunk = store.acceptHunk("/repo/a.ts", files.get("/repo/a.ts")!, 0);
  assert.equal(accHunk.success, false);

  const rejHunk = await store.rejectHunk("/repo/a.ts", files.get("/repo/a.ts")!, 0);
  assert.equal(rejHunk.success, false);
  assert.equal(files.get("/repo/a.ts"), "ai-edit\nline2\n");

  // 恢复空闲后一切正常，且 undo/redo 仍受同一守卫约束
  busy = false;
  const okRev = await store.revertFiles(["/repo/a.ts"]);
  assert.deepEqual(okRev.revertedFiles, ["/repo/a.ts"]);
  assert.equal(files.get("/repo/a.ts"), "base\nline2\n");

  busy = true;
  const blockedUndo = await store.undo();
  assert.equal(blockedUndo.success, false);
  assert.equal(files.get("/repo/a.ts"), "base\nline2\n");

  busy = false;
  const okUndo = await store.undo();
  assert.equal(okUndo.success, true);
  assert.equal(files.get("/repo/a.ts"), "ai-edit\nline2\n");

  busy = true;
  const blockedRedo = await store.redo();
  assert.equal(blockedRedo.success, false);

  busy = false;
  const okRedo = await store.redo();
  assert.equal(okRedo.success, true);
  assert.equal(files.get("/repo/a.ts"), "base\nline2\n");
});

test("clearBusyGuard 仅清除匹配守卫，防旧实例 shutdown 误伤", async () => {
  const { files, fs } = createMemoryFs({ "/repo/b.ts": "v0\n" });
  const store = new CheckpointReviewStore({ fs });
  store.captureBaselineIfUnset("/repo/b.ts");
  files.set("/repo/b.ts", "v1\n");

  const oldGuard = () => false;
  const newGuard = () => true;
  store.setBusyGuard(oldGuard);
  store.setBusyGuard(newGuard);
  store.clearBusyGuard(oldGuard);

  const blocked = store.acceptFiles(["/repo/b.ts"]);
  assert.equal(blocked.success, false, "旧守卫 clear 不得清掉新守卫");

  store.clearBusyGuard(newGuard);
  const allowed = store.acceptFiles(["/repo/b.ts"]);
  assert.equal(allowed.success, true);
});
