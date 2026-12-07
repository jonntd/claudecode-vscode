/**
 * 后端单元测试 —— 供应商路由的凭据 fail-closed 语义。
 *
 * 背景(2026-12-06 审计):applyProviderRoutingEnv / buildProviderRoutingSettingsJson
 *   此前只在供应商**配了** key 时才清理继承的 ANTHROPIC_API_KEY。未配 key 的供应商
 *   (UI 明确允许保存,只给一条 noApiKeyWarning)会把用户 shell 环境或
 *   ~/.claude/settings.json environmentVariables 里的**真实 Anthropic 凭据**原样带进
 *   子进程 env,随请求发给第三方网关 —— 凭据外泄给第三方,且请求必然 401。
 *
 * 语义:端点指向官方 Anthropic 时继承凭据是正确的(用户就是拿自己的 key 打官方),不能清;
 *   指向第三方且供应商未配 key 时必须清空(空串/--settings 抑制),让请求明确 401 失败。
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  applyProviderRoutingEnv,
  buildProviderRoutingSettingsJson,
  type ProviderRoutingResolution,
} from "../src/modelProviders/routingEnv";

const THIRD_PARTY: ProviderRoutingResolution = {
  providerId: "glm",
  modelId: "glm-4.6",
  apiType: "anthropic-messages",
  baseUrl: "https://open.bigmodel.cn/api/anthropic",
  apiKey: null,
};

const OFFICIAL: ProviderRoutingResolution = {
  ...THIRD_PARTY,
  baseUrl: "https://api.anthropic.com",
};

function seedInheritedCredentials(): NodeJS.ProcessEnv {
  return {
    ANTHROPIC_API_KEY: "sk-ant-user-real-key",
    ANTHROPIC_AUTH_TOKEN: "user-real-oauth-token",
  };
}

test("第三方端点 + 未配 key → 继承凭据被清空(fail-closed)", () => {
  const env = seedInheritedCredentials();
  applyProviderRoutingEnv(env, THIRD_PARTY);
  assert.equal(env.ANTHROPIC_BASE_URL, "https://open.bigmodel.cn/api/anthropic");
  assert.equal(env.ANTHROPIC_API_KEY, undefined, "真实 key 不得随请求发往第三方");
  assert.equal(env.ANTHROPIC_AUTH_TOKEN, undefined, "真实 token 不得随请求发往第三方");
});

test("官方端点 + 未配 key → 继承凭据保留(用户就是拿自己的 key 打官方)", () => {
  const env = seedInheritedCredentials();
  applyProviderRoutingEnv(env, OFFICIAL);
  assert.equal(env.ANTHROPIC_API_KEY, "sk-ant-user-real-key");
  assert.equal(env.ANTHROPIC_AUTH_TOKEN, "user-real-oauth-token");
});

test("第三方端点 + 已配 key → 用供应商 key,继承凭据仍被清", () => {
  const env = seedInheritedCredentials();
  applyProviderRoutingEnv(env, { ...THIRD_PARTY, apiKey: "  glm-key  " });
  assert.equal(env.ANTHROPIC_AUTH_TOKEN, "glm-key", "key 应 trim 后注入");
  assert.equal(env.ANTHROPIC_API_KEY, undefined);
});

test("--settings 载荷:第三方 + 未配 key → 显式空串抑制继承凭据", () => {
  const json = buildProviderRoutingSettingsJson(THIRD_PARTY);
  assert.ok(json !== undefined);
  const parsed = JSON.parse(json) as { env: Record<string, string> };
  assert.equal(parsed.env.ANTHROPIC_AUTH_TOKEN, "");
  assert.equal(parsed.env.ANTHROPIC_API_KEY, "");
  assert.equal(parsed.env.ANTHROPIC_BASE_URL, "https://open.bigmodel.cn/api/anthropic");
  assert.ok(!json.includes("sk-ant-user-real-key"));
});

test("--settings 载荷:官方端点 + 未配 key → 不动凭据键", () => {
  const json = buildProviderRoutingSettingsJson(OFFICIAL);
  assert.ok(json !== undefined);
  const parsed = JSON.parse(json) as { env: Record<string, string> };
  assert.equal(parsed.env.ANTHROPIC_AUTH_TOKEN, undefined);
  assert.equal(parsed.env.ANTHROPIC_API_KEY, undefined);
});

test("--settings 载荷:第三方 + 已配 key → 注入供应商 key", () => {
  const json = buildProviderRoutingSettingsJson({ ...THIRD_PARTY, apiKey: "glm-key" });
  assert.ok(json !== undefined);
  const parsed = JSON.parse(json) as { env: Record<string, string> };
  assert.equal(parsed.env.ANTHROPIC_AUTH_TOKEN, "glm-key");
  assert.equal(parsed.env.ANTHROPIC_API_KEY, "");
});

test("无路由 → env 与 --settings 均零改动", () => {
  const env = seedInheritedCredentials();
  applyProviderRoutingEnv(env, undefined);
  assert.equal(env.ANTHROPIC_API_KEY, "sk-ant-user-real-key");
  assert.equal(env.ANTHROPIC_BASE_URL, undefined);
  assert.equal(buildProviderRoutingSettingsJson(undefined), undefined);
});