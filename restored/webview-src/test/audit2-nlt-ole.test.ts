/**
 * audit2-nlt-ole.test.ts —— 第 44 轮 SubagentTranscript NLt/OLE 深还原钉死。
 *
 * 原体锚点（index.pretty.js）：
 *   ① NLt @273817-273861（DEn @273918 / NEn @273948 / ILt @273496 /
 *      SLt @273404 / vLt @273864 / Yse @273910 / Zse @273904 /
 *      Rp @186609 / ca @186724 / Kk @187454 / KWe @186921 / bEn @273392）
 *      —— prompt 兜底为消息模型实例 new Rp("user",[ca(text)],{uuid:void 0})。
 *   ② WRt @278254-278262 / WLn @278268-278287 / OLe @278264 / URt @278289 /
 *      Cae @278380-278390 / ULn @278329 / VRt @278320 / HRt @278359 /
 *      jLn @278353 / F5 @266601 —— 只计 assistant tool_use +
 *      leavesOutHiddenRows/hiddenFromChat 跳过 + 增量组续接。
 *
 * 数据面：mainAgentCalls 在 store.ts:2274 仍为空占位（另一代理名下）——
 * 全部用例 mainSends:[]，断言行为=原版在空 mainSends 下的逐字行为
 * （labeled 恒不命中 → sender-less；stamped → hidden）。
 */
import "./setup";
import assert from "node:assert/strict";
import { test } from "node:test";
import { NLt, OLe, WRt, Cae, Rp, ca } from "../components/SubagentTranscript";
import { LLt } from "../components/messageMeta";

const EMPTY_RECORD = { mainSends: [] as unknown[], prompt: undefined, forked: false };
const FRESH_STATE = { nextSend: 0, promptSeen: false };

/* ── ① NLt:prompt 兜底 = Rp 消息模型实例（原体 @273846-273851） ── */
test("NLt prompt fallback produces Rp message-model instance with uuid void 0", () => {
  const out = NLt({ built: [], live: [], prompt: "dig for gold", record: EMPTY_RECORD, state: FRESH_STATE });
  assert.equal(out.length, 1);
  const row = out[0] as Rp;
  assert.ok(row instanceof Rp, "prompt fallback must be Rp instance (old code pushed plain object)");
  assert.equal(row.type, "user");
  assert.equal(row.uuid, undefined);
  assert.equal(row.content.length, 1);
  assert.ok(row.content[0] instanceof ca);
  assert.deepEqual(row.content[0].content, { type: "text", text: "dig for gold" });
});

test("NLt empty/blank prompt yields empty rows", () => {
  assert.deepEqual(NLt({ built: [], live: [], prompt: "", record: EMPTY_RECORD, state: FRESH_STATE }), []);
  assert.deepEqual(
    NLt({ built: [], live: [], prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE }),
    [],
  );
});

/* ── ① NLt:DEn/NEn 去重（原体 @273918-273952）── */
test("NLt DEn/NEn replaces built assistant row with matched live row (identity)", () => {
  const block = { type: "text", text: "hello" };
  const built = [{ type: "assistant", uuid: "frame-1", content: [{ content: block }] }];
  const live = [{ type: "assistant", uuid: "frame-1", content: [{ content: { type: "text", text: "hello" } }] }];
  const out = NLt({ built, live, prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE });
  assert.equal(out.length, 1, "matched live row replaces built row instead of duplicating");
  assert.equal(out[0], live[0], "live (streaming-state) row identity must win");
});

test("NLt keeps both rows when live assistant content differs (no multiset match)", () => {
  const built = [{ type: "assistant", uuid: "frame-2", content: [{ content: { type: "text", text: "a" } }] }];
  const live = [{ type: "assistant", uuid: "frame-2", content: [{ content: { type: "text", text: "b" } }] }];
  const out = NLt({ built, live, prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE });
  assert.equal(out.length, 2);
  assert.equal(out[0], built[0]);
  assert.equal(out[1], live[0]);
});

/* ── ① NLt:ILt/SLt/vLt 分类（原体 @273496/@273404/@273864,空 mainSends 行为）── */
test("NLt live user text row -> sender-less Rp rebuild, Jse member (LLt true)", () => {
  const live = [{ type: "user", uuid: "u-2", content: [{ content: { type: "text", text: "a directive" } }] }];
  const out = NLt({ built: [], live, prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE });
  assert.equal(out.length, 1);
  const row = out[0] as Rp;
  assert.ok(row instanceof Rp, "sender-less classification rebuilds row as Rp");
  assert.equal(row.uuid, "u-2");
  assert.deepEqual(row.content[0].content, { type: "text", text: "a directive" });
  assert.equal(LLt(row), true, "sender-less rows join Jse -> readOnlyHidden");
});

test("NLt isSynthetic user row -> hidden -> kept as-is (identity, not Jse)", () => {
  const live = [
    { type: "user", uuid: "u-3", isSynthetic: true, content: [{ content: { type: "text", text: "sys" } }] },
  ];
  const out = NLt({ built: [], live, prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE });
  assert.equal(out.length, 1);
  assert.equal(out[0], live[0], "hidden rows pass through untouched (queued=false -> hidden)");
  assert.equal(LLt(out[0]), false);
});

test("NLt tool_result-only user row kept as-is; mixed row rebuilt with text line", () => {
  const trOnly = [
    { type: "user", uuid: "u-4", content: [{ content: { type: "tool_result", tool_use_id: "t9" } }] },
  ];
  const out1 = NLt({ built: [], live: trOnly, prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE });
  assert.equal(out1.length, 1);
  assert.equal(out1[0], trOnly[0]);

  const mixed = [
    {
      type: "user",
      uuid: "u-5",
      content: [{ content: { type: "text", text: "mix" } }, { content: { type: "tool_result", tool_use_id: "t9" } }],
    },
  ];
  const out2 = NLt({ built: [], live: mixed, prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE });
  assert.equal(out2.length, 1);
  const row = out2[0] as Rp;
  assert.ok(row instanceof Rp);
  assert.deepEqual(row.content[0].content, { type: "text", text: "mix" });
});

test("NLt interrupt text -> plain rebuild (Kk @187454)", () => {
  const live = [
    { type: "user", uuid: "u-6", content: [{ content: { type: "text", text: "[Request interrupted by user]" } }] },
  ];
  const out = NLt({ built: [], live, prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE });
  const row = out[0] as Rp;
  assert.ok(row instanceof Rp);
  assert.deepEqual(row.content[0].content, { type: "text", text: "[Request interrupted by user]" });
  assert.equal(LLt(row), false, "plain rows are not Jse/YIe members");
});

test("NLt task-notification text -> notice rebuild, YIe member (LLt true)", () => {
  const text = "<task-notification>\n<summary>fixed the bug</summary>\n<task-id>t-1</task-id>\n</task-notification>";
  const live = [{ type: "user", uuid: "u-7", content: [{ content: { type: "text", text } }] }];
  const out = NLt({ built: [], live, prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE });
  const row = out[0] as Rp;
  assert.ok(row instanceof Rp);
  assert.deepEqual(row.content[0].content, { type: "text", text });
  assert.equal(LLt(row), true, "notice rows join YIe -> readOnlyHidden");
});

test("NLt coordinator origin with empty mainSends -> sender-less (never labeled), KWe unwraps body", () => {
  const ape = "The coordinator sent a message while you were working:\n";
  const lpe = "\n\nAddress this before completing your current task.";
  const live = [
    { type: "user", uuid: "u-8", origin: { kind: "coordinator" }, content: [{ content: { type: "text", text: `${ape}body${lpe}` } }] },
  ];
  const out = NLt({ built: [], live, prompt: undefined, record: EMPTY_RECORD, state: FRESH_STATE });
  const row = out[0] as Rp;
  assert.ok(row instanceof Rp);
  assert.deepEqual(row.content[0].content, { type: "text", text: "body" }, "coordinator wrapper stripped; indexOf on empty mainSends misses -> sender-less");
});

test("NLt forked + fork-boilerplate prefix -> sender-less:fork with Zse cache identity", () => {
  const live = [
    { type: "user", uuid: "u-9", content: [{ content: { type: "text", text: "<fork-boilerplate>\nbody here" } }] },
  ];
  const record = { mainSends: [] as unknown[], prompt: "SPECIAL-DIRECTIVE", forked: true };
  const out1 = NLt({ built: [], live, prompt: undefined, record, state: { ...FRESH_STATE } });
  const row = out1[0] as Rp;
  assert.ok(row instanceof Rp);
  assert.equal(LLt(row), true);
  const out2 = NLt({ built: [], live, prompt: undefined, record, state: { ...FRESH_STATE } });
  assert.equal(out2[0], row, "Zse bLt cache returns the same rebuilt row for the same source row");
});

test("NLt does not mutate caller state object (let l = {...o} spread copy @273827)", () => {
  const st = { nextSend: 3, promptSeen: true, forkFrameSeen: false };
  NLt({ built: [], live: [], prompt: "", record: EMPTY_RECORD, state: st });
  assert.deepEqual(st, { nextSend: 3, promptSeen: true, forkFrameSeen: false });
});

/* ── ② Cae/OLe 计数规则（原体 @278380-278390,发布版非 ANT 逐行成组）── */
test("Cae counts only assistant tool_use blocks; user rows contribute 0", () => {
  const rows = [
    { type: "user", content: [{ content: { type: "tool_use", id: "x", name: "Bash" } }] },
    {
      type: "assistant",
      content: [
        { content: { type: "tool_use", id: "1", name: "Read" } },
        { content: { type: "tool_use", id: "2", name: "Bash" } },
        { content: { type: "text", text: "hi" } },
      ],
    },
  ];
  assert.equal(Cae(rows, {}), 2);
  assert.equal(Cae([rows[0]], {}), 0, "old countToolCalls counted any-row tool_use");
});

test("Cae skips hiddenFromChat rows only under leavesOutHiddenRows option", () => {
  const rows = [
    { type: "assistant", hiddenFromChat: true, content: [{ content: { type: "tool_use", id: "1", name: "Bash" } }] },
  ];
  assert.equal(Cae(rows, {}), 1);
  assert.equal(Cae(rows, { leavesOutHiddenRows: true }), 0);
});

test("OLe (non-ANT) groups per row with per-row counts", () => {
  const rows = [
    { type: "user", content: [{ content: { type: "text", text: "q" } }] },
    {
      type: "assistant",
      content: [
        { content: { type: "tool_use", id: "1", name: "Read" } },
        { content: { type: "tool_use", id: "2", name: "Bash" } },
      ],
    },
  ];
  const groups = OLe(rows);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].messages.length, 1);
  assert.equal(groups[0].messages[0].idx, 0);
  assert.equal(groups[0].messages[0].msg, rows[0]);
  assert.equal(groups[0].toolCallCount, 0);
  assert.equal(groups[1].toolCallCount, 2);
});

/* ── ② WRt/WLn 增量组续接（原体 @278254-278287）── */
test("WRt continues groups incrementally when rows extend the previous prefix", () => {
  const r0 = { type: "user", content: [{ content: { type: "text", text: "q" } }] };
  const r1 = { type: "assistant", content: [{ content: { type: "tool_use", id: "1", name: "Read" } }] };
  const r2 = { type: "assistant", content: [{ content: { type: "tool_use", id: "2", name: "Bash" } }] };
  const rows1 = [r0, r1];
  const groups1 = OLe(rows1);
  const groups2 = WRt([r0, r1, r2], { messages: rows1, groups: groups1 });
  assert.equal(groups2.length, 3);
  assert.equal(groups2[0], groups1[0], "prefix groups are reused by identity");
  assert.equal(groups2[1], groups1[1]);
  assert.equal(groups2[2].messages[0].idx, 2);
  assert.equal(groups2[2].toolCallCount, 1);
});

test("WRt falls back to full OLe when prefix check fails or lengths equal", () => {
  const r0 = { type: "user", content: [{ content: { type: "text", text: "q" } }] };
  const r1 = { type: "assistant", content: [{ content: { type: "tool_use", id: "1", name: "Read" } }] };
  const groups1 = OLe([r0, r1]);
  const other = { type: "user", content: [{ content: { type: "text", text: "other" } }] };
  const full = WRt([r0, r1], { messages: [other], groups: groups1 });
  assert.equal(full.length, 2);
  assert.notEqual(full[0], groups1[0], "non-prefix -> full recompute, fresh group objects");
  const sameLen = WRt([r0, r1], { messages: [r0, r1], groups: groups1 });
  assert.notEqual(sameLen[0], groups1[0], "equal length (no growth) -> full recompute");
});

test("WRt passes options channel through to Cae", () => {
  const hidden = {
    type: "assistant",
    hiddenFromChat: true,
    content: [{ content: { type: "tool_use", id: "1", name: "Bash" } }],
  };
  const groups = WRt(
    [hidden, { type: "assistant", content: [{ content: { type: "tool_use", id: "2", name: "Read" } }] }],
    { messages: [], groups: [] },
    { leavesOutHiddenRows: true },
  );
  assert.equal(groups.length, 2);
  assert.equal(groups[0].toolCallCount, 0, "hidden row counted as 0 under leavesOutHiddenRows");
  assert.equal(groups[1].toolCallCount, 1);
});

/* ── ② ANT 分支（window.IS_ANT 运行时恒 false;1:1 保真照抄,测试期手动开启）── */
test("ANT branch groups foldable rows and splits groups with <=1 tool call", () => {
  (globalThis.window as unknown as { IS_ANT?: boolean }).IS_ANT = true;
  try {
    const u0 = { type: "user", content: [{ content: { type: "tool_result", tool_use_id: "t1" } }] };
    const a1 = {
      type: "assistant",
      content: [
        { content: { type: "thinking", thinking: "hmm" } },
        { content: { type: "tool_use", id: "1", name: "Read" } },
      ],
    };
    const a2 = { type: "assistant", content: [{ content: { type: "tool_use", id: "2", name: "Bash" } }] };
    const groups = OLe([u0, a1, a2]);
    assert.equal(groups.length, 3, "group {u0,a1} has 1 tool call -> split into singles");
    for (const g of groups) assert.equal(g.messages.length, 1);
    assert.equal(groups[0].toolCallCount, 0);
    assert.equal(groups[1].toolCallCount, 1);
    assert.equal(groups[2].toolCallCount, 1);

    const a0 = { type: "assistant", content: [{ content: { type: "tool_use", id: "1", name: "Read" } }] };
    const b1 = { type: "assistant", content: [{ content: { type: "tool_use", id: "2", name: "Grep" } }] };
    const grouped = OLe([a0, b1]);
    assert.equal(grouped.length, 1);
    assert.equal(grouped[0].messages.length, 2);
    assert.equal(grouped[0].toolCallCount, 2);
  } finally {
    (globalThis.window as unknown as { IS_ANT?: boolean }).IS_ANT = false;
  }
});

test("ANT branch folds hiddenFromChat assistant rows under leavesOutHiddenRows", () => {
  (globalThis.window as unknown as { IS_ANT?: boolean }).IS_ANT = true;
  try {
    const hidden = {
      type: "assistant",
      hiddenFromChat: true,
      content: [{ content: { type: "tool_use", id: "1", name: "Bash" } }],
    };
    const folded = OLe([hidden], { leavesOutHiddenRows: true });
    assert.equal(folded.length, 1);
    assert.equal(folded[0].toolCallCount, 0);
    const plain = OLe([hidden]);
    assert.equal(plain[0].toolCallCount, 1);
  } finally {
    (globalThis.window as unknown as { IS_ANT?: boolean }).IS_ANT = false;
  }
});

/* ── Rp/ca 消息模型行为钉死（原体 @186609/@186724）── */
test("ca version/revision + toolResult signal semantics", () => {
  const b = new ca({ type: "tool_use", id: "x", name: "Bash" });
  assert.equal(b.version, 0);
  assert.equal(b.isPartial, false);
  b.setToolResult({ is_error: false });
  assert.equal(b.version, 1);
  assert.deepEqual((b.toolResult as unknown as { value: unknown }).value, { is_error: false });
  const p = new ca({ type: "text", text: "t" }, true);
  assert.equal(p.isPartial, true);
  assert.notEqual(p.startTime, null);
});

test("Rp isEmpty + copyWith keeps prototype and refreshes compactSummary signal", () => {
  const empty = new Rp("user", [], {});
  assert.equal(empty.isEmpty, true);
  const m = new Rp("user", [new ca({ type: "text", text: "hi" })], { uuid: "u9" });
  assert.equal(m.isEmpty, false);
  const m2 = m.copyWith({ blockIndex: 2 });
  assert.ok(m2 instanceof Rp, "copyWith preserves Rp prototype");
  assert.equal(m2.blockIndex, 2);
  assert.notEqual(m2.compactSummary, m.compactSummary, "copyWith recreates compactSummary signal");
  assert.equal(m2.uuid, "u9");
});
