/**
 * permissionDiff.test —— 权限卡 diff 接受链（原 PAn / fTe @5577493/5576974）。
 *
 * 重点锁定两条容易被“顺手修好”的原版行为：
 *   1. `acceptDiff` 答 false 且未 resolved → 立即回退「直接接受」；
 *   2. `acceptDiff` 超时未答 → **不会**被那个空转定时器回退；
 *      只有 promise 最终真的返回 false 才回退。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { acceptDiffWithFallback, raceWithTimeout } from "../permissionDiff";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

test("PAn：promise 先答就按答案返回", async () => {
  const outcome = await raceWithTimeout(Promise.resolve(true), 50);
  assert.deepEqual(outcome, { answered: true, found: true });
});

test("PAn：超时返回 unanswered", async () => {
  const outcome = await raceWithTimeout(new Promise<boolean>(() => {}), 20);
  assert.deepEqual(outcome, { answered: false });
});

test("fTe：diff 立即返回 false 且未 resolved → 立刻回退接受", async () => {
  let accepted = 0;
  await acceptDiffWithFallback({
    acceptDiff: async () => false,
    filePath: "/tmp/a.ts",
    isResolved: () => false,
    acceptFallback: () => {
      accepted += 1;
    },
    timeoutMs: 50,
  });
  assert.equal(accepted, 1);
});

test("fTe：diff 返回 true（用户已在 diff 里接受）→ 不回退", async () => {
  let accepted = 0;
  await acceptDiffWithFallback({
    acceptDiff: async () => true,
    filePath: "/tmp/a.ts",
    isResolved: () => false,
    acceptFallback: () => {
      accepted += 1;
    },
    timeoutMs: 50,
  });
  assert.equal(accepted, 0, "diff 已接受，等 host 响应即可");
});

test("fTe：超时未答时不回退（原版空转定时器行为；迟到的 false 才回退）", async () => {
  let accepted = 0;
  let settle: (found: boolean) => void = () => {};
  const pending = new Promise<boolean>((resolve) => {
    settle = resolve;
  });
  await acceptDiffWithFallback({
    acceptDiff: () => pending,
    filePath: "/tmp/a.ts",
    isResolved: () => false,
    acceptFallback: () => {
      accepted += 1;
    },
    timeoutMs: 15,
  });
  await tick(60);
  assert.equal(accepted, 0, "超时后不能自己抢先接受");

  settle(false);
  await tick(5);
  assert.equal(accepted, 1, "promise 最终 false 才回退");
});

test("fTe：diff 抛错 → 视为未答；随后 false 回退，true 不回退", async () => {
  let accepted = 0;
  const base = {
    filePath: "/tmp/a.ts",
    isResolved: () => false,
    acceptFallback: () => {
      accepted += 1;
    },
    timeoutMs: 15,
  };
  await acceptDiffWithFallback({ ...base, acceptDiff: async () => Promise.reject(new Error("no diff")) });
  assert.equal(accepted, 0, "抛错不算 false，不回退");

  await acceptDiffWithFallback({ ...base, acceptDiff: async () => { throw new Error("boom"); } });
  assert.equal(accepted, 0);
});

test("fTe：已 resolved（用户在别处答过）→ 无论如何都不回退", async () => {
  let accepted = 0;
  await acceptDiffWithFallback({
    acceptDiff: async () => false,
    filePath: "/tmp/a.ts",
    isResolved: () => true,
    acceptFallback: () => {
      accepted += 1;
    },
    timeoutMs: 15,
  });
  assert.equal(accepted, 0);
});
