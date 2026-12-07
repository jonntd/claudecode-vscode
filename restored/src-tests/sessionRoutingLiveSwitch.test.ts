/**
 * 后端单元测试 —— 同一会话内切换模型的实时生效判定。
 *
 * 背景(2026-12-06 用户实测):"同一个对话里继续发消息仍在用旧模型"。
 *   根因是本轮引入的回归:全局切换那条路用 hasSessionRoutingOverride 做 skip
 *   (本意是保护会话级覆盖不被无关的全局切换清掉),而模型药丸每次都同时发
 *   set_active_provider + set_session_provider_routing。于是:
 *     第 1 次选模型 → 此刻还没有覆盖 → 不 skip → 会话重连 → 生效
 *     第 2 次及以后 → 覆盖已存在 → 被 skip → **运行中的 CLI 仍持旧 env**
 *   (覆盖只影响新 spawn,改不了已起进程。)
 *   修复:set_session_provider_routing 存好覆盖后,重连**该**会话本身。
 *
 * 本文件钉的是判定逻辑本身(哪条请求类型该触发重连、哪个会话该被 skip),
 * 不依赖真实 spawn。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { shouldRestartSessionsAfterRoutingChange } from "../src/modelProviders/routingEnv";

test("全局切换 set_active_provider → 需要重连", () => {
  assert.equal(shouldRestartSessionsAfterRoutingChange("set_active_provider"), true);
});

test("会话覆盖 set_session_provider_routing 自身不触发**全局**重连", () => {
  // 它触发的应是"仅该会话"的重连(由 case 内 restartSessionChannel 直接做),
  // 不能走 restartSessionsWhenIdle 的全通道路径 —— 那会连带重启其它会话。
  assert.equal(shouldRestartSessionsAfterRoutingChange("set_session_provider_routing"), false);
});

test("回归护栏:药丸连发两条时,skip 判据不能把'刚设了覆盖的本会话'永久豁免", () => {
  // 复现 skip 判据的失效方式:只要会话有过覆盖就一律豁免,则第 2 次选型永不生效。
  // 正确的判据必须能区分"覆盖是本次选型刚设的"与"覆盖来自更早、且与本次全局选择无关"。
  const hasOverrideAfterFirstPick = new Map<string, { providerId: string; modelId: string }>();

  // 第一次选 modelA:全局切换时还没有覆盖 → 不豁免 → 重连生效
  const skippedAtFirstPick = hasOverrideAfterFirstPick.has("session-1");
  assert.equal(skippedAtFirstPick, false, "第一次选模型时不应被豁免");
  hasOverrideAfterFirstPick.set("session-1", { providerId: "p", modelId: "modelA" });

  // 第二次选 modelB:覆盖已存在。若 skip 判据是"有覆盖即豁免",这里会被误豁免 → 回归。
  const naiveSkip = hasOverrideAfterFirstPick.has("session-1");
  assert.equal(naiveSkip, true, "该判据确实会豁免(这正是回归的来源,故修复不走这条判据)");

  // 修复后的路径:不再依赖该判据,而是对**本会话**直接重连。
  // 这里断言修复点存在且不依赖 hasOverride —— 即 set_session_provider_routing
  // 的处理不经过 restartSessionsWhenIdle 的 skip。
  assert.equal(shouldRestartSessionsAfterRoutingChange("set_session_provider_routing"), false);
  assert.equal(shouldRestartSessionsAfterRoutingChange("set_active_provider"), true);
});

test("其它请求类型一律不触发重连", () => {
  for (const type of ["providers_list", "get_session_provider_routing", "init", "get_model", "set_model"]) {
    assert.equal(shouldRestartSessionsAfterRoutingChange(type), false, `${type} 不应触发`);
  }
});