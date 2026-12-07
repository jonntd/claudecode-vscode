/**
 * 后端单元测试 —— 全局供应商切换后的会话自动重连判定。
 *
 * 背景(2026-12-05):用户反馈"切换模型必须手动 reload window 才生效"。
 *   根因:CLI 仅在 spawn 时读取 ANTHROPIC_BASE_URL/MODEL(路由经 applyProviderRoutingEnv
 *   与 CLI --settings 注入),已常驻会话拿不到新路由。原行为要用户 reload。
 *   修复:set_active_provider 成功后,在 response 发出之后调用 restartSessionsWhenIdle(),
 *   让空闲会话在 turn 边界安全重连,新会话重新读取路由缓存。
 *
 * 覆盖:
 *  1. 只有全局 set_active_provider 触发重连(持久化 defaultModelSelection,重启不丢)。
 *  2. set_session_provider_routing 不触发——会话级覆盖以通道实例为键,closeChannel 会
 *     clearActiveSessionRouting,重启后覆盖失效(回退全局),与用户"仅此会话换模型"意图冲突。
 *  3. 其它请求类型/异常输入一律不触发。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { shouldRestartSessionsAfterRoutingChange } from "../src/modelProviders/routingEnv";

test("全局切换 set_active_provider → 触发会话重连", () => {
  assert.equal(shouldRestartSessionsAfterRoutingChange("set_active_provider"), true);
});

test("会话级覆盖 set_session_provider_routing → 不触发(重启会丢覆盖)", () => {
  assert.equal(shouldRestartSessionsAfterRoutingChange("set_session_provider_routing"), false);
});

test("其它请求类型与异常输入 → 一律不触发", () => {
  for (const value of [
    "providers_list",
    "get_session_provider_routing",
    "init",
    "add_personal_model",
    "",
    null,
    undefined,
    42,
    {},
  ]) {
    assert.equal(shouldRestartSessionsAfterRoutingChange(value), false, `unexpected restart for ${String(value)}`);
  }
});
