/**
 * 后端单元测试 —— spawn 命令行的落盘脱敏。
 *
 * 背景(2026-12-06 审计):buildProviderRoutingSettingsJson 把供应商 ANTHROPIC_AUTH_TOKEN
 *   塞进 `--settings` 的 JSON,整串作为单个 argv 交给 spawn。sdkDebugLog 在 debug 开启时
 *   把完整 argv 追加写进磁盘日志 —— 第三方供应商的 key 以明文留在磁盘上。
 *
 * 语义:sdkDebugLog 落盘前必须过 redactSecrets,密钥替换为 [REDACTED]。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { redactSecrets } from "../src/redaction/redactionEngine";

const SECRET = "sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** 复刻 processTransport spawn 处 sdkDebugLog 的实参形态。 */
function spawnCommandLine(settingsEnv: Record<string, string>): string {
  return `Spawning Claude Code: claude --settings ${JSON.stringify({ env: settingsEnv })}`;
}

test("--settings 里的供应商 AUTH_TOKEN 落盘前被脱敏", () => {
  const line = spawnCommandLine({
    ANTHROPIC_BASE_URL: "https://open.bigmodel.cn/api/anthropic",
    ANTHROPIC_AUTH_TOKEN: SECRET,
    ANTHROPIC_MODEL: "glm-4.6",
  });
  const redacted = redactSecrets(line);
  assert.ok(!redacted.includes(SECRET), "明文 key 不得进磁盘日志");
  assert.ok(redacted.includes("ANTHROPIC_BASE_URL"), "非敏感字段应保留可读");
  assert.ok(redacted.includes("glm-4.6"));
});

test("env 风格的 key 赋值同样被脱敏(覆盖非 JSON 日志行)", () => {
  const redacted = redactSecrets(`ANTHROPIC_API_KEY=${SECRET}`);
  assert.ok(!redacted.includes(SECRET));
});

test("普通命令行不受影响(避免误伤导致日志不可读)", () => {
  const line = "Spawning Claude Code: claude --model claude-sonnet-5 --resume abc123";
  assert.equal(redactSecrets(line), line);
});