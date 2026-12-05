/**
 * 后端单元测试 —— 权限规则 `Tool(content)` 解析/格式化（src/schema/permissionRules.ts）。
 *
 * 权限规则直接决定"哪些命令免确认"，解析错误 = 安全边界错误。
 * 断言覆盖：bare/call/malformed 三态、转义括号往返、工具别名归一、ANSI 清洗、MCP 服务器名净化。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  parsePermissionRule,
  splitPermissionRule,
  formatPermissionRule,
  aliasToolName,
  stripAnsiSequences,
  sanitizeServerName,
  hasEnvVarRef,
  hasWildcard,
} from "../src/schema/permissionRules";

test("parsePermissionRule: bare / call / malformed 三态", () => {
  assert.deepEqual(parsePermissionRule("Bash"), { kind: "bare" });
  assert.deepEqual(parsePermissionRule("mcp__server__tool"), { kind: "bare" });
  assert.deepEqual(parsePermissionRule("Bash(ls)"), { kind: "call", toolName: "Bash", rawContent: "ls" });
  assert.deepEqual(parsePermissionRule("Read(~/.claude/**)"), {
    kind: "call",
    toolName: "Read",
    rawContent: "~/.claude/**",
  });
  assert.deepEqual(parsePermissionRule("Bash("), { kind: "malformed" });
  assert.deepEqual(parsePermissionRule("Bash(ls"), { kind: "malformed" });
});

test("splitPermissionRule: 空内容/通配 * 折叠为裸工具名", () => {
  assert.deepEqual(splitPermissionRule("Bash(*)"), { toolName: "Bash" });
  assert.deepEqual(splitPermissionRule("Bash()"), { toolName: "Bash" });
  assert.deepEqual(splitPermissionRule("Bash(git *)"), { toolName: "Bash", ruleContent: "git *" });
});

test("splitPermissionRule: 转义括号正确解转义", () => {
  assert.deepEqual(splitPermissionRule("Bash(git \\(x\\))"), { toolName: "Bash", ruleContent: "git (x)" });
});

test("formatPermissionRule 与 splitPermissionRule 往返一致", () => {
  const rule = { toolName: "Bash", ruleContent: "git (x)" };
  const text = formatPermissionRule(rule);
  assert.equal(text, "Bash(git \\(x\\))");
  assert.deepEqual(splitPermissionRule(text), rule);
});

test("aliasToolName: 旧工具名 Task → Agent，其余原样", () => {
  assert.equal(aliasToolName("Task"), "Agent");
  assert.equal(aliasToolName("Bash"), "Bash");
  assert.equal(splitPermissionRule("Task(general)").toolName, "Agent");
});

test("stripAnsiSequences: CSI 序列剥离", () => {
  assert.equal(stripAnsiSequences("\u001b[31mred\u001b[0m ok"), "red ok");
});

test("sanitizeServerName: 非法字符转下划线，claude.ai 前缀折叠", () => {
  assert.equal(sanitizeServerName("a b/c"), "a_b_c");
  assert.equal(sanitizeServerName("claude.ai My Server!"), "claude_ai_My_Server");
});

test("hasEnvVarRef / hasWildcard", () => {
  assert.equal(hasEnvVarRef("${FOO}"), true);
  assert.equal(hasEnvVarRef("${FOO:-bar}"), true);
  assert.equal(hasEnvVarRef("$FOO"), false);
  assert.equal(hasWildcard("Bash(git *)"), true);
  assert.equal(hasWildcard("Bash(ls)"), false);
});
