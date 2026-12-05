/**
 * 后端单元测试 —— 密钥脱敏引擎（src/redaction/redactionEngine.ts）。
 *
 * 这是日志/诊断输出前的最后一道闸：漏脱敏 = 密钥进磁盘日志。
 * 断言分三类：
 *   1. 高置信度 token（env 赋值、Bearer、厂商前缀 key）必须脱敏；
 *   2. 普通代码/自然语言不得误伤（假阳性会让日志不可读）；
 *   3. PEM 私钥块与 URL userinfo 必须整段替换。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  redactSecrets,
  redactPemBlocks,
  redactUrlCredentials,
  hasPrivateKeyBlock,
} from "../src/redaction/redactionEngine";

test("env 风格赋值：OPENAI_API_KEY / AWS_SECRET_ACCESS_KEY / GITHUB_TOKEN 全部脱敏", () => {
  assert.equal(redactSecrets("export OPENAI_API_KEY=sk-abcdef1234567890abcdef"), "export OPENAI_API_KEY=[REDACTED]");
  assert.equal(
    redactSecrets("AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"),
    "AWS_SECRET_ACCESS_KEY=[REDACTED]",
  );
  assert.equal(
    redactSecrets("GITHUB_TOKEN=ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"),
    "GITHUB_TOKEN=[REDACTED]",
  );
});

test("Authorization: Bearer token 脱敏，URL 与引号结构保留", () => {
  assert.equal(
    redactSecrets('curl -H "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abc.def" https://x'),
    'curl -H "Authorization: [REDACTED]" https://x',
  );
});

test("厂商前缀 key（sk-ant-）独立出现也脱敏", () => {
  assert.equal(redactSecrets("sk-ant-api03-abcdefghijklmnop"), "[REDACTED]");
});

test("普通代码与自然语言不误伤", () => {
  const plain = 'const normal = "hello world";';
  assert.equal(redactSecrets(plain), plain);
  assert.equal(redactSecrets("git diff --stat"), "git diff --stat");
  assert.equal(redactSecrets(""), "");
});

test("PEM 私钥块整段替换为 [REDACTED]（真实块体 ≥64 字符）", () => {
  const body = "MIIEowIBAAKCAQEA1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6";
  const pem = `-----BEGIN RSA PRIVATE KEY-----\n${body}\n-----END RSA PRIVATE KEY-----`;
  assert.equal(hasPrivateKeyBlock(pem), true);
  assert.equal(redactPemBlocks(pem), "[REDACTED]");
});

test("URL userinfo 凭据整体移除（保留主机与路径）", () => {
  assert.equal(redactUrlCredentials("https://user:pass@example.com/path"), "https://example.com/path");
  assert.equal(redactUrlCredentials("no-url-here"), "no-url-here");
});
