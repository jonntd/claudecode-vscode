/**
 * engineSurface.test —— 引擎面板（Mods）管理器协议行为
 *
 * 覆盖原 class Ufe 的关键可达语义（不依赖 DOM 的部分）：
 *   attach/state 握手、render 并发与世代守卫、推送去重与上限、
 *   toast 超时归一、status 覆盖、roster 归一、invalidate 的双路径、
 *   以及 parseEnginePush / parseRoster 的帧解析。
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  EngineSurfaceManager,
  LogRowStore,
  normalizePluginName,
  parseEnginePush,
  parseRoster,
  promptsScreenedOf,
  sanitizePluginText,
  toastTimeout,
  type EngineHost,
} from "../engineSurface";

/** 测试用最小信号（与引擎管理器 track() 约定一致） */
function makeSignal<T>(value: T): { value: T; peek(): T; subscribe(fn: () => void): () => void } {
  const listeners = new Set<() => void>();
  return {
    get value() {
      return value;
    },
    set value(next: T) {
      value = next;
      for (const fn of [...listeners]) fn();
    },
    peek: () => value,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  } as never;
}

interface Harness {
  manager: EngineSurfaceManager;
  requests: Array<Record<string, unknown>>;
  logRows: Array<{ plugin: string; text: string }>;
  events: string[];
  channel: ReturnType<typeof makeSignal<string | undefined>>;
  served: ReturnType<typeof makeSignal<boolean | undefined>>;
  reply: (request: Record<string, unknown>) => unknown;
}

function makeHarness(): Harness {
  const requests: Array<Record<string, unknown>> = [];
  const logRows: Array<{ plugin: string; text: string }> = [];
  const events: string[] = [];
  const channel = makeSignal<string | undefined>(undefined);
  const served = makeSignal<boolean | undefined>(undefined);
  const named = makeSignal<string[] | undefined>(undefined);
  const kept = makeSignal<string | boolean | undefined>(undefined);
  const reply = (request: Record<string, unknown>): unknown => {
    if (request.type === "engine_ui_state") return { available: true, hooked: ["AbovePrompt"] };
    if (request.type === "engine_ui_attach") return { snapshot: { statuses: [], toasts: [], panes: undefined } };
    if (request.type === "engine_ui_render") return { component: request.component, instanceId: request.instanceId, hooked: true };
    if (request.type === "engine_ui_panes") return { roster: { panes: [] } };
    return {};
  };
  const host: EngineHost = {
    channelId: channel as never,
    served: served as never,
    named: named as never,
    kept: kept as never,
    request: (request) => {
      requests.push(request);
      return Promise.resolve(reply(request));
    },
    logEvent: (name) => events.push(name),
    insertLogRows: (rows) => logRows.push(...rows),
    removeLogRows: () => {
      logRows.length = 0;
    },
    noteInput: () => undefined,
    isHoldingCards: () => false,
    isCardDue: () => false,
    answerPromptAsks: () => () => undefined,
    createSignal: makeSignal as never,
    metaRow: (text: string, awayFromPrompt?: boolean) => ({ type: "meta", text, statusAwayFromPrompt: awayFromPrompt }),
  };
  const manager = new EngineSurfaceManager(host);
  manager.setShown(true);
  return { manager, requests, logRows, events, channel, served, reply };
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

test("attach 握手：served=true 时发 engine_ui_attach 并置 available", async () => {
  const h = makeHarness();
  h.channel.value = "ch-1";
  await tick();
  await tick();
  assert.ok(
    h.requests.some((r) => r.type === "engine_ui_state"),
    "通道就绪先探 engine_ui_state",
  );
  assert.ok(
    h.requests.some((r) => r.type === "engine_ui_attach"),
    "available=true 后发 engine_ui_attach",
  );
  assert.equal(h.manager.available.peek(), true);
  assert.equal(h.manager.isHooked("AbovePrompt"), true, "hooked 名单随 state 下发");
});

test("render：面板组件直连 ask；行级组件受并发上限但最终完成", async () => {
  const h = makeHarness();
  h.channel.value = "ch-1";
  h.served.value = true;
  await tick();
  await tick();
  const panel = await h.manager.render({ component: "Pane", instanceId: "p1" });
  assert.equal(panel?.hooked, true);
  const row = await h.manager.render({ component: "ToolUse", instanceId: "t1" });
  assert.equal(row?.instanceId, "t1");
  const renders = h.requests.filter((r) => r.type === "engine_ui_render");
  assert.equal(renders.length, 2);
});

test("推送：同 uuid 去重、status 覆盖、toast 上限 3、log 归一插件名", async () => {
  const h = makeHarness();
  h.channel.value = "ch-1";
  h.served.value = true;
  await tick();
  await tick();
  h.manager.acceptPush({ kind: "status", uuid: "s1", plugin: "demo", text: "working" });
  h.manager.acceptPush({ kind: "status", uuid: "s2", plugin: "demo", text: "done" });
  assert.deepEqual(h.manager.statuses.peek(), [{ plugin: "demo", text: "done" }], "同插件状态覆盖");

  for (const uuid of ["t1", "t2", "t3", "t4"]) {
    h.manager.acceptPush({ kind: "toast", uuid, plugin: "demo", text: `toast ${uuid}` });
  }
  h.manager.acceptPush({ kind: "toast", uuid: "t4", plugin: "demo", text: "toast t4" });
  assert.equal(h.manager.toasts.peek().length, 3, "上限 3 条");
  assert.equal(h.manager.toasts.peek().at(-1)?.id, "t4");

  h.manager.acceptPush({ kind: "log", uuid: "l1", plugin: "", text: "hello" });
  assert.deepEqual(h.logRows.at(-1), { plugin: "unnamed", text: "hello" }, "空插件名归一为 unnamed");
});

test("invalidate：无 key 走全局 epoch；有 key 走实例 epoch", () => {
  const h = makeHarness();
  h.manager.invalidate(undefined);
  assert.equal(h.manager.epoch.peek(), 1);
  const before = h.manager.epochFor("ToolUse", "t1");
  h.manager.invalidate(["ToolUse:t1"]);
  const after = h.manager.epochFor("ToolUse", "t1");
  assert.notEqual(before, after, "实例 epoch 递增后 epochFor 变化");
  assert.equal(after.split(":")[0], "1", "全局 epoch 不再变化");
});

test("roster：title 归一、缺失用 id、可选项映射", () => {
  const h = makeHarness();
  const roster = parseRoster({
    panes: [{ id: "pane-1", plugin: "demo", close_on_escape: true }],
    shown_id: "pane-1",
  });
  assert.ok(roster !== undefined, "roster 解析成功");
  h.manager.takeRoster(roster);
  const taken = h.manager.roster.peek() as {
    panes: Array<{ id: string; title: string; closeOnEscape?: boolean }>;
    shownId: string;
  };
  assert.equal(taken.panes[0].title, "pane-1");
  assert.equal(taken.panes[0].closeOnEscape, true);
  assert.equal(taken.shownId, "pane-1");
});

test("ping 帧解析：ui_toast/ui_status/ui_log/ui_invalidate/ui_panes/ui_focus", () => {
  assert.deepEqual(parseEnginePush({ type: "system", subtype: "ui_toast", uuid: "u", plugin: "demo", text: "hi", timeout_ms: 1200 }), {
    kind: "toast",
    uuid: "u",
    plugin: "demo",
    text: "hi",
    timeoutMs: 1200,
  });
  assert.equal(parseEnginePush({ type: "system", subtype: "ui_toast", uuid: "u", plugin: "demo" }), undefined);
  assert.deepEqual(parseEnginePush({ type: "system", subtype: "ui_status", plugin: "demo", text: null }), {
    kind: "status",
    uuid: "",
    plugin: "demo",
    text: null,
  });
  assert.deepEqual(
    parseEnginePush({
      type: "system",
      subtype: "ui_invalidate",
      uuid: "u",
      instances: [{ surface: "vscode", component: "ToolUse", instance_id: "t1" }, { surface: "vscode" }],
    }),
    { kind: "invalidate", uuid: "u", instances: [{ surface: "vscode", component: "ToolUse", instanceId: "t1" }] },
  );
  const panes = parseEnginePush({
    type: "system",
    subtype: "ui_panes",
    uuid: "u",
    panes: [{ id: "p1", plugin: "demo", rows: 5 }],
    shown_id: "p1",
  });
  assert.equal(panes?.roster.panes[0].rows, 5);
  assert.equal(
    parseEnginePush({ type: "system", subtype: "ui_focus", uuid: "u", client_id: "c", component: "ToolUse", instance_id: "t", plugin: "demo", key: "k" }),
    undefined,
    "非 AbovePrompt/Pane 站点不接收 focus",
  );
  assert.equal(parseEnginePush({ type: "assistant" }), undefined);
  assert.equal(promptsScreenedOf({ type: "system", subtype: "status", promptsScreened: true }), true);
  assert.equal(promptsScreenedOf({ type: "system", subtype: "ui_invalidate", prompts_screened: true }), true);
});

test("文本工具：控制字符转义、截断加省略号、插件名上限 64", () => {
  assert.equal(sanitizePluginText("a\u0007b", 100), "a\\u0007b");
  assert.equal(sanitizePluginText("ab\n\n  cd", 100), "ab cd");
  assert.equal(sanitizePluginText("x".repeat(20), 5).length, 5);
  assert.equal(normalizePluginName(""), "unnamed");
  assert.equal(toastTimeout(undefined), 4000);
  assert.equal(toastTimeout(999999), 60000);
  assert.equal(toastTimeout(0), 4000);
});

test("LogRowStore：超过 300 行时按插件 FIFO 丢弃并写 notice", () => {
  const store = new LogRowStore((text, away) => ({ type: "meta", text, statusAwayFromPrompt: away }));
  let messages: Array<Record<string, any>> = [];
  let boundary = 0;
  for (let i = 0; i < 305; i += 1) {
    const result = store.append(messages, [{ plugin: "demo", text: `line ${i}` }], boundary, () => true);
    messages = result.messages;
    boundary = result.boundary;
  }
  const own = messages.filter((row) => store.isOwn(row));
  assert.ok(own.length <= 300 + 1, `自身行数受限于 300（实际 ${own.length}）`);
  assert.ok(messages.some((row) => String(row.text).includes("no longer shown")), "写了丢弃 notice");
  assert.equal(store.cuts, 1);
  const removed = store.remove(messages, boundary);
  assert.ok(removed.messages.length < messages.length, "remove 清掉插件行");
  assert.equal(removed.boundary, 0);
});

test("parseRoster：缺 panes 返回 undefined、非法 pane 过滤", () => {
  assert.equal(parseRoster({}), undefined);
  const roster = parseRoster({
    panes: [{ id: "a", plugin: "p" }, { id: "b" }, { id: "c", plugin: "q", hold_toasts: true, columns: 80 }],
    focused_id: "c",
  });
  assert.equal(roster?.panes.length, 2);
  assert.equal(roster?.panes[1].holdToasts, true);
  assert.equal(roster?.panes[1].columns, 80);
  assert.equal(roster?.focusedId, "c");
  assert.equal(roster?.focusRequestedId, null);
});
