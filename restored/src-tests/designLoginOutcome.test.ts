/**
 * 后端单元测试 —— Design 登录的 done 事件状态机。
 *
 * 背景(2026-12-06 审计):`done` 分支此前无条件先调 `fail(new Error(parsed.ok ? "" : …))`。
 *   fail 无守卫地 resolveOutcome({ok:false, message: error.message ?? 兜底}),而
 *   `new Error("").message` 是空串(`??` 只挡 null/undefined)→ outcome 被
 *   {ok:false, message:""} 敲定;紧随其后的 resolveOutcome({ok:true}) 落在已 settled 的
 *   promise 上被静默丢弃 —— **整块成功分支是死代码,登录成功恒返回空文案失败**。
 *
 * 注入方式:DesignLoginManager 的 getClaudeBinary 是构造依赖,指向一个只回 JSON 行的脚本即可。
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { DesignLoginManager, type ClaudeBinaryInfo } from "../src/bridge/claudeCommandRunner";

/** 造一个只往 stdout 打指定 JSON 行就退出的假 claude 可执行文件。 */
function fakeBinary(dir: string, lines: string[]): ClaudeBinaryInfo {
  const script = join(dir, "fake-claude.sh");
  writeFileSync(script, `#!/bin/sh\n${lines.map((line) => `printf '%s\\n' '${line}'`).join("\n")}\n`, "utf8");
  chmodSync(script, 0o755);
  return { command: script, args: [], env: {}, pathToClaudeCodeExecutable: script };
}

async function outcomeFor(lines: string[]): Promise<{ ok: boolean; message?: string }> {
  const dir = mkdtempSync(join(tmpdir(), "design-login-"));
  try {
    const manager = new DesignLoginManager({ error: () => {} }, () => fakeBinary(dir, lines));
    const session = manager.signIn(dir);
    return await session.outcome;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("done ok:true → outcome 是成功(缺陷版会被空串 message 的失败 outcome 抢先敲定)", async () => {
  const outcome = await outcomeFor(['{"event":"done","ok":true}']);
  assert.equal(outcome.ok, true, `登录成功不得报失败,实际=${JSON.stringify(outcome)}`);
});

test("done ok:true 带 message → 成功且透传文案", async () => {
  const outcome = await outcomeFor(['{"event":"done","ok":true,"message":"signed in"}']);
  assert.equal(outcome.ok, true);
  assert.equal(outcome.message, "signed in");
});

test("done ok:false → 失败且带上游文案", async () => {
  const outcome = await outcomeFor(['{"event":"done","ok":false,"message":"browser closed"}']);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.message, "browser closed");
});

test("done ok:false 无 message → 失败且用兜底文案(不是空串)", async () => {
  const outcome = await outcomeFor(['{"event":"done","ok":false}']);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.message, "sign-in failed");
});