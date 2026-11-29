/**
 * recovered-findSessionSeed.test —— findSessionSeed(Qfe @199985-199997)与 yq
 * (@199979-199981)的语义钉死。
 *
 * 期望值全部由原 bundle 代码逐字推导(index.pretty.js:199985-199997),不是
 * 「看着对」:未归档优先于归档 → 同归档态取 yq 大者 → 同 yq 保留先出现者;
 * yq = max(lastModifiedTime, teleportSavedAt ?? 0)。
 * 测试对象用 plain { value } 双,与具体 signal 实现无关。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { findSessionSeed, yq } from "../components/recovered/findSessionSeed";
import type { TeleportableSession } from "../components/recovered/findSessionSeed";

/** 测试双:字段面与原会话类一致(@194898-194915) */
interface FakeSession extends TeleportableSession {
  sessionId: { value: string };
}

function fake(
  id: string,
  from: string | undefined,
  opts: {
    archived?: boolean;
    lastModified?: number;
    savedAt?: number | undefined;
  } = {},
): FakeSession {
  return {
    sessionId: { value: id },
    teleportedFromSessionId: { value: from },
    archived: { value: opts.archived ?? false },
    lastModifiedTime: { value: opts.lastModified ?? 0 },
    teleportSavedAt: { value: opts.savedAt },
  };
}

// ── yq:活跃度 = max(lastModifiedTime, teleportSavedAt ?? 0)──────────────

test("yq:teleportSavedAt 缺省时退回 lastModifiedTime(?? 0)", () => {
  assert.equal(yq(fake("a", "r", { lastModified: 1000, savedAt: undefined })), 1000);
});

test("yq:teleportSavedAt 更晚则取 teleportSavedAt", () => {
  assert.equal(yq(fake("a", "r", { lastModified: 500, savedAt: 2000 })), 2000);
});

test("yq:lastModifiedTime 更晚则取 lastModifiedTime", () => {
  assert.equal(yq(fake("a", "r", { lastModified: 3000, savedAt: 2000 })), 3000);
});

// ── findSessionSeed:候选过滤 ────────────────────────────────────────────

test("空集合返回 undefined", () => {
  assert.equal(findSessionSeed([], "remote-1"), undefined);
});

test("无 teleportedFromSessionId 匹配的候选 → undefined(含异 id)", () => {
  const sessions = [
    fake("a", undefined),
    fake("b", "other-remote"),
    fake("c", "remote-1", { lastModified: 5 }),
  ];
  assert.equal(findSessionSeed(sessions, "remote-1")?.sessionId.value, "c");
  assert.equal(findSessionSeed(sessions, "remote-2"), undefined);
});

test("t=undefined 时,teleportedFromSessionId=undefined 的候选也命中(原码 ===/!== 逐字比较,非假设)", () => {
  // 原码:`if (i.teleportedFromSessionId.value !== t) continue;`
  // t=undefined 与 value=undefined 不满足 !==,故不跳过 → "a" 入选(平局保先)。
  // 两个调用点(200410/309106)实际传的都是 session id 字符串,此为纯语义钉死。
  const sessions = [
    fake("a", undefined),
    fake("b", "other-remote"),
    fake("c", "remote-1", { lastModified: 5 }),
  ];
  assert.equal(
    findSessionSeed(sessions, undefined as unknown as string)?.sessionId.value,
    "a",
  );
});

test("唯一匹配候选原样返回", () => {
  const want = fake("solo", "remote-1", { lastModified: 42 });
  const got = findSessionSeed([fake("x", undefined), want], "remote-1");
  assert.equal(got, want);
});

// ── findSessionSeed:未归档优先 ──────────────────────────────────────────

test("未归档优先于归档,即使归档候选更活跃(条件 n.archived && !i.archived)", () => {
  const archivedHot = fake("hot", "remote-1", {
    archived: true,
    lastModified: 9999,
  });
  const unarchivedCold = fake("cold", "remote-1", { lastModified: 1 });
  // 归档在前
  assert.equal(
    findSessionSeed([archivedHot, unarchivedCold], "remote-1")?.sessionId.value,
    "cold",
  );
  // 归档在后:归档候选不得顶替未归档
  assert.equal(
    findSessionSeed([unarchivedCold, archivedHot], "remote-1")?.sessionId.value,
    "cold",
  );
});

test("全部归档时仍按活跃度选最佳归档种子", () => {
  const a = fake("a", "remote-1", { archived: true, lastModified: 100 });
  const b = fake("b", "remote-1", { archived: true, savedAt: 200, lastModified: 50 });
  assert.equal(
    findSessionSeed([a, b], "remote-1")?.sessionId.value,
    "b",
  );
});

// ── findSessionSeed:同归档态按 yq 取大 ──────────────────────────────────

test("同未归档态:活跃度高者胜(两个未归档)", () => {
  const low = fake("low", "remote-1", { lastModified: 5 });
  const high = fake("high", "remote-1", { lastModified: 9 });
  assert.equal(
    findSessionSeed([low, high], "remote-1")?.sessionId.value,
    "high",
  );
  // 顺序颠倒结果不变
  assert.equal(
    findSessionSeed([high, low], "remote-1")?.sessionId.value,
    "high",
  );
});

test("yq 混合来源:teleportSavedAt 抬高活跃度可反超 lastModifiedTime", () => {
  const lastModifiedOnly = fake("lm", "remote-1", { lastModified: 100, savedAt: undefined });
  const savedAtLater = fake("saved", "remote-1", { lastModified: 50, savedAt: 200 });
  assert.equal(
    findSessionSeed([lastModifiedOnly, savedAtLater], "remote-1")?.sessionId.value,
    "saved",
  );
});

// ── findSessionSeed:平局与组合 ──────────────────────────────────────────

test("同归档态同活跃度:保留先出现者(严格 >,非 >=)", () => {
  const first = fake("first", "remote-1", { lastModified: 100 });
  const second = fake("second", "remote-1", { lastModified: 100 });
  assert.equal(
    findSessionSeed([first, second], "remote-1")?.sessionId.value,
    "first",
  );
});

test("组合场景:未归档低活跃 → 归档高活跃 → 未归档更高活跃,最终取后者", () => {
  const coldUnarchived = fake("cold", "remote-1", { lastModified: 1 });
  const hotArchived = fake("hot-arch", "remote-1", {
    archived: true,
    lastModified: 9999,
  });
  const warmUnarchived = fake("warm", "remote-1", { lastModified: 10 });
  assert.equal(
    findSessionSeed([coldUnarchived, hotArchived, warmUnarchived], "remote-1")?.sessionId
      .value,
    "warm",
  );
});
