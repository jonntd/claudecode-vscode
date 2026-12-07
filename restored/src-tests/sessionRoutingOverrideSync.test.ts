/**
 * 后端单元测试 —— 会话级路由覆盖的同步读取访问器。
 *
 * 背景(2026-12-06):全局供应商切换后的自动重连要跳过"用户显式钉了模型"的会话
 *   (closeChannel 会 clearActiveSessionRouting,重启即销毁覆盖)。判定必须走同步访问器——
 *   providerSettings().getSessionRouting 是 async 门面(返回 Promise),拿它与 null 比较
 *   恒为 true,会让**所有**会话被跳过、自动重连彻底失效。本测试钉住同步语义防回归。
 *
 * runtime 未启动时访问器不得创建单例(避免读路径产生启动副作用),返回 false。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { hasSessionRoutingOverrideSync } from "../src/modelProviders/runtime";

test("runtime 未启动 → 返回 false 且不抛(不创建单例)", () => {
  assert.equal(hasSessionRoutingOverrideSync({}), false);
  assert.equal(hasSessionRoutingOverrideSync(Object.create(null)), false);
});

test("不同 sessionKey 互不干扰(空 runtime 下均为 false)", () => {
  const a = {};
  const b = {};
  assert.equal(hasSessionRoutingOverrideSync(a), false);
  assert.equal(hasSessionRoutingOverrideSync(b), false);
  assert.equal(hasSessionRoutingOverrideSync(a), false);
});