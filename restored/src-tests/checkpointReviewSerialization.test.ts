/**
 * 后端单元测试 —— 审阅栈变更操作的串行化。
 *
 * 背景(2026-12-06 审计):undo/redo/revertFiles/rejectHunk 都是「同步 pop → await 落盘
 *   → 压对侧栈」三段式,整体不原子。宿主消息泵对 request 不 await
 *   (cliBridgeManager handleRequest fire-and-forget),这些请求天然并发:双击撤销会让
 *   两个调用各取不同 record 再交错落盘,一次点击撤掉两步,Redo 以错乱顺序重放。
 *
 * 语义:并发调用被串行化 —— 前一个操作完整结束(含压栈)后,后一个才开始。
 * 用带延迟的 writeDiskOverride 强制拉开交错窗口,断言执行顺序而非仅最终状态。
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

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 造两步可撤销的修改(两轮 revert)。 */
async function seedTwoSteps(store: CheckpointReviewStore, files: Map<string, string>): Promise<void> {
  store.captureBaselineIfUnset("/repo/a.ts");
  files.set("/repo/a.ts", "v1\n");
  const first = await store.revertFiles(["/repo/a.ts"]);
  assert.deepEqual(first.revertedFiles, ["/repo/a.ts"]);

  store.captureBaselineIfUnset("/repo/a.ts");
  files.set("/repo/a.ts", "v2\n");
  const second = await store.revertFiles(["/repo/a.ts"]);
  assert.deepEqual(second.revertedFiles, ["/repo/a.ts"]);
}

test("并发 undo 被串行化:两次撤销依次完整执行,不交错", async () => {
  const { files, fs } = createMemoryFs({ "/repo/a.ts": "base\n" });
  const events: string[] = [];
  const store = new CheckpointReviewStore({
    fs,
    writeDiskOverride: async (filePath) => {
      events.push(`write-begin:${filePath}`);
      await delay(20);
      events.push(`write-end:${filePath}`);
    },
  });
  await seedTwoSteps(store, files);
  assert.equal(store.canUndo, true);

  // 同时发起两次撤销 —— 复现双击
  const [a, b] = await Promise.all([store.undo(), store.undo()]);

  assert.equal(a.success, true, "第一次撤销应成功");
  assert.equal(b.success, true, "第二次撤销应成功(栈里有两步)");
  // 串行化的判据:每一次落盘的 begin/end 必须成对相邻,不得交叉
  for (let i = 0; i < events.length; i += 2) {
    assert.ok(
      events[i].startsWith("write-begin") && events[i + 1]?.startsWith("write-end"),
      `落盘窗口被交叉,说明操作未串行: ${JSON.stringify(events)}`,
    );
  }
});

test("undo 与 redo 并发也不交错", async () => {
  const { files, fs } = createMemoryFs({ "/repo/a.ts": "base\n" });
  const events: string[] = [];
  const store = new CheckpointReviewStore({
    fs,
    writeDiskOverride: async (filePath) => {
      events.push(`begin:${filePath}`);
      await delay(20);
      events.push(`end:${filePath}`);
    },
  });
  await seedTwoSteps(store, files);

  const [u, r] = await Promise.all([store.undo(), store.redo()]);
  // 两个都应有确定结果(一个成功一个失败,或都成功),但不得抛未捕获错
  assert.equal(typeof u.success, "boolean");
  assert.equal(typeof r.success, "boolean");
  for (let i = 0; i < events.length; i += 2) {
    assert.ok(
      events[i].startsWith("begin") && events[i + 1]?.startsWith("end"),
      `落盘窗口被交叉: ${JSON.stringify(events)}`,
    );
  }
});

test("revertFiles 与 undo 并发不交错", async () => {
  const { files, fs } = createMemoryFs({ "/repo/a.ts": "base\n" });
  const events: string[] = [];
  const store = new CheckpointReviewStore({
    fs,
    writeDiskOverride: async (filePath) => {
      events.push(`begin:${filePath}`);
      await delay(20);
      events.push(`end:${filePath}`);
    },
  });
  store.captureBaselineIfUnset("/repo/a.ts");
  files.set("/repo/a.ts", "v1\n");
  await store.revertFiles(["/repo/a.ts"]);

  const [, u] = await Promise.all([store.revertFiles(["/repo/a.ts"]), store.undo()]);
  assert.equal(typeof u.success, "boolean");
  for (let i = 0; i < events.length; i += 2) {
    assert.ok(
      events[i].startsWith("begin") && events[i + 1]?.startsWith("end"),
      `落盘窗口被交叉: ${JSON.stringify(events)}`,
    );
  }
});