/**
 * 后端单元测试 —— liveSessionRegistry（活跃会话锁文件登记表）。
 *
 * 覆盖：
 *  1. readProcessStartToken 的"尽力而为"契约：任何 spawn 失败都必须 resolve(undefined)，
 *     绝不 reject。2026-12-05 回归：`/bin/ps` 在受限沙箱抛 EPERM 时，同步抛出曾让
 *     Promise 变 rejected，经 readOwnProcessToken 无 catch 链变成 unhandled rejection，
 *     直接中断扩展激活（门禁第 7 道实测复现）。
 *  2. 记录解析/归一的纯函数契约（pid 文件名、CoreRecord 白名单、holder/activity 归类）。
 *  3. 路径归一与 token 比较语义（未知即相同）。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  readProcessStartToken,
  parsePidFileName,
  parseCoreRecord,
  holderOf,
  activityOf,
  tokensOverlap,
  normalizeProjectDir,
  normalizePathForCompare,
  procStartTimeOf,
  readFileLimited,
  MAX_RECORD_BYTES,
} from "../src/bridge/liveSessionRegistry";

test("readProcessStartToken: execFile 同步抛错（EPERM）→ resolve undefined，不 reject", async () => {
  const boom = (() => {
    const error = new Error("spawn EPERM") as NodeJS.ErrnoException;
    error.code = "EPERM";
    throw error;
  }) as unknown as typeof import("node:child_process").execFile;
  await assert.doesNotReject(() => readProcessStartToken(4242, { platform: "darwin", execFile: boom }));
  assert.equal(await readProcessStartToken(4242, { platform: "darwin", execFile: boom }), undefined);
});

test("readProcessStartToken: execFile 回调错误 → undefined；成功 → 去空白 token", async () => {
  const failing = ((_f: string, _a: string[], _o: unknown, cb: (e: Error | null, out: string) => void) => {
    cb(new Error("ps: no such process"), "");
  }) as unknown as typeof import("node:child_process").execFile;
  assert.equal(await readProcessStartToken(99, { platform: "darwin", execFile: failing }), undefined);

  const ok = ((_f: string, _a: string[], _o: unknown, cb: (e: null, out: string) => void) => {
    cb(null, "  Mon Dec  1 10:00:00 2026\n");
  }) as unknown as typeof import("node:child_process").execFile;
  assert.equal(await readProcessStartToken(99, { platform: "darwin", execFile: ok }), "Mon Dec  1 10:00:00 2026");
});

test("readProcessStartToken: pid<=1 与 win32 直接 undefined（不 spawn）", async () => {
  let called = 0;
  const spy = (() => {
    called++;
  }) as unknown as typeof import("node:child_process").execFile;
  assert.equal(await readProcessStartToken(1, { platform: "darwin", execFile: spy }), undefined);
  assert.equal(await readProcessStartToken(1234, { platform: "win32", execFile: spy }), undefined);
  assert.equal(called, 0);
});

test("parsePidFileName: 规范名/前导零/非数字", () => {
  assert.deepEqual(parsePidFileName("4242.json"), { pid: 4242, canonical: true });
  assert.deepEqual(parsePidFileName("04242.json"), { pid: 4242, canonical: false });
  assert.equal(parsePidFileName("abc.json"), null);
});

test("parseCoreRecord: 白名单外字段丢弃、缺省 cwd 用 ?、非法 startedAt 归零", () => {
  const record = parseCoreRecord({
    cwd: "/work",
    startedAt: 1700000000000,
    procStart: "Mon Dec  1 10:00:00 2026",
    kind: "interactive",
    status: "busy",
    entrypoint: "cli",
    sessionId: "s-1",
    pidDomain: "darwin",
  });
  assert.equal(record.cwd, "/work");
  assert.equal(record.kind, "interactive");
  assert.equal(record.status, "busy");

  const rejected = parseCoreRecord({ kind: "zombie", status: "zombie", startedAt: -5 });
  assert.equal(rejected.kind, undefined, "非白名单 kind 必须丢弃");
  assert.equal(rejected.status, undefined, "非白名单 status 必须丢弃");
  assert.equal(rejected.cwd, "?", "缺省 cwd 固定为 ?");
  assert.equal(rejected.startedAt, 0, "负值 startedAt 归零");
  assert.equal(parseCoreRecord(null).cwd, "?", "非对象输入不得抛错");
});

test("holderOf / activityOf: 归类表", () => {
  assert.equal(holderOf({ kind: "interactive", entrypoint: "cli" }), "terminal");
  assert.equal(holderOf({ kind: "interactive", entrypoint: "claude-vscode" }), "vscode");
  assert.equal(holderOf({ kind: "interactive", entrypoint: "claude-desktop" }), "desktop");
  assert.equal(holderOf({ kind: "interactive", entrypoint: "claude-desktop-3p" }), "desktop");
  assert.equal(holderOf({ kind: "interactive", entrypoint: "other" }), "other");
  assert.equal(holderOf({ kind: "bg", entrypoint: "cli" }), "other", "非 interactive kind 优先判 other");

  assert.equal(activityOf({ status: "busy" }), "running");
  assert.equal(activityOf({ status: "waiting" }), "waiting");
  assert.equal(activityOf({ status: "shell" }), "idle");
  assert.equal(activityOf({}), "idle");
});

test("tokensOverlap: 任一侧未知视为相同（防 PID 复用误判）", () => {
  assert.equal(tokensOverlap(undefined, "x"), true);
  assert.equal(tokensOverlap("x", undefined), true);
  assert.equal(tokensOverlap("x", "x"), true);
  assert.equal(tokensOverlap("x", "y"), false);
});

test("normalizeProjectDir: 分隔符归一、尾斜杠去除、NFC、大小写折叠", () => {
  assert.equal(normalizeProjectDir("/a/b/", false), "/a/b");
  assert.equal(normalizeProjectDir("C:\\Work\\App\\", true), "c:/work/app");
  assert.equal(normalizeProjectDir("/", false), "/", "根路径保留");
  assert.equal(normalizePathForCompare("/A\\B", true), "/a/b");
});

test("procStartTimeOf: procStartFt 优先", () => {
  assert.equal(procStartTimeOf({ procStartFt: "ft", procStart: "raw" }), "ft");
  assert.equal(procStartTimeOf({ procStart: "raw" }), "raw");
});

test("readFileLimited: 超限/非文件 → null 且回调；ENOENT 静默", async () => {
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = await mkdtemp(join(tmpdir(), "lsr-"));
  try {
    const big = join(dir, "big.json");
    await writeFile(big, "x".repeat(MAX_RECORD_BYTES + 1));
    let flagged = 0;
    assert.equal(await readFileLimited(big, MAX_RECORD_BYTES, () => flagged++), null);
    assert.equal(flagged, 1, "超限必须回调 onUnreadable");

    const small = join(dir, "small.json");
    await writeFile(small, '{"a":1}');
    assert.equal(await readFileLimited(small, MAX_RECORD_BYTES), '{"a":1}');

    let missingFlagged = 0;
    assert.equal(await readFileLimited(join(dir, "nope.json"), MAX_RECORD_BYTES, () => missingFlagged++), null);
    assert.equal(missingFlagged, 0, "ENOENT 不触发 onUnreadable（正常竞态）");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
