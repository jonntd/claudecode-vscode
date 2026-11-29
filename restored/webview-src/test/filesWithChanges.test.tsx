/**
 * filesWithChanges.test.tsx —— Antigravity Changes 变更栏单元与交互测试。
 */

import "./setup";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { FilesWithChangesBar } from "../components/FilesWithChangesBar";

test("FilesWithChangesBar: 无待决文件变更时返回 null", () => {
  const session = {
    permissionRequests: { value: [] },
    messages: { value: [] },
  };
  const context = {} as any;
  const html = renderToString(h(FilesWithChangesBar, { session: session as any, context }));
  assert.equal(html, "");
});

test("FilesWithChangesBar: 存在 Edit 权限请求时 1:1 渲染 Antigravity 样式变更栏", () => {
  const acceptCalls: any[] = [];
  const rejectCalls: any[] = [];
  const mockReq = {
    id: "req-1",
    toolName: "Edit",
    inputs: {
      file_path: "restored/src/bridge/cliBridgeManager.ts",
      new_string: "line1\nline2\nline3\nline4\nline5\nline6\nline7",
      old_string: "del1\ndel2",
    },
    accept: (inputs: any) => acceptCalls.push(inputs),
    reject: (msg: string) => rejectCalls.push(msg),
  };

  const session = {
    sessionId: "test-session-1",
    permissionRequests: { value: [mockReq] },
    messages: { value: [] },
    claudeChannelId: "test-ch",
  };
  const context = {} as any;

  const html = renderToString(h(FilesWithChangesBar, { session: session as any, context }));

  // 1. 验证文件行与统计
  assert.ok(html.includes("cliBridgeManager.ts"), "应包含文件名");
  assert.ok(html.includes("restored/src/bridge/cliBridgeManager.ts"), "应包含完整相对路径");
  assert.ok(html.includes("+7"), "应包含绿色新增行数 +7");
  assert.ok(html.includes("-2"), "应包含红色删除行数 -2");

  // 2. 验证汇总底栏
  assert.ok(html.includes("1 File With Changes"), "应包含文件数量统计标签");
  assert.ok(html.includes("Reject all"), "应包含 Reject all 按钮");
  assert.ok(html.includes("Accept all"), "应包含 Accept all 按钮");
});

test("FilesWithChangesBar: 从 messages 中的 Write/Edit tool_use 块成功捕获已执行改动", () => {
  const session = {
    sessionId: "test-session-2",
    permissionRequests: { value: [] },
    messages: {
      value: [
        { type: "user", text: "新建文件" },
        {
          type: "assistant",
          content: [
            {
              content: {
                type: "tool_use",
                id: "call-write-1",
                name: "Write",
                input: {
                  file_path: "/home/dev/test.md",
                  content: "line 1\nline 2\nline 3",
                },
              },
            },
          ],
        },
      ],
    },
  };
  const context = {} as any;

  const html = renderToString(h(FilesWithChangesBar, { session: session as any, context }));

  assert.ok(html.includes("test.md"), "应捕获并展示 test.md");
  assert.ok(html.includes("+3"), "应计算出 Write 写入的 3 行");
  assert.ok(html.includes("1 File With Changes"), "应展示 1 File With Changes 聚合底栏");
  assert.ok(html.includes("Accept all"), "底栏包含 Accept all");
  assert.ok(html.includes("Revert"), "应包含单项 Revert 回滚按钮");
});
