/**
 * slashCommands.test.ts —— 斜杠命令解析器真身单测（round 15）。
 * 覆盖：Pse/kIt 切分、QLt 表项+门控（bare/needsAdvertisedList/applies/yields）、
 * LIt 非 slash 门控、NIt/gp 文案、复制栈（ZEn/GEn/iLe/nLe/bW/jLt/qEn/KEn）。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  Pse,
  kIt,
  QLt,
  LIt,
  pW,
  NIt,
  gp,
  ZEn,
  GEn,
  iLe,
  bW,
  jLt,
  qEn,
  KEn,
} from "../slashCommands";

describe("Pse / kIt 切分", () => {
  it("Pse: 无参 / 带 / 非 slash", () => {
    assert.deepEqual(Pse("/status"), { name: "status", args: "" });
    assert.deepEqual(Pse("/copy 2"), { name: "copy", args: "2" });
    assert.deepEqual(Pse("foo bar"), { name: "foo", args: "bar" });
    assert.deepEqual(Pse("/plan   open  "), { name: "plan", args: "open" });
  });
  it("kIt: (MCP) 后缀", () => {
    assert.deepEqual(kIt("/github (MCP) listprs"), { commandName: "github (MCP)", args: "listprs", isMcp: true });
    assert.deepEqual(kIt("/github (MCP)"), { commandName: "github (MCP)", args: "", isMcp: true });
    assert.deepEqual(kIt("/plan open"), { commandName: "plan", args: "open", isMcp: false });
    assert.equal(kIt("plan open"), null);
  });
});

describe("QLt 解析与门控", () => {
  const base = {};
  it("status：bare，无参命中、有参不命中", () => {
    assert.deepEqual(QLt("/status", base), { kind: "status" });
    assert.equal(QLt("/status extra", base), undefined);
  });
  it("copy：any 参数透传", () => {
    assert.deepEqual(QLt("/copy 2", base), { kind: "copy", args: "2" });
    assert.deepEqual(QLt("/copy", base), { kind: "copy", args: "" });
  });
  it("plan：needsAdvertisedList（宣告缺失/kept 不命中）", () => {
    assert.equal(QLt("/plan open", base), undefined);
    assert.equal(
      QLt("/plan open", { advertised: [{ name: "plan" }], advertisedIsKept: true }),
      undefined,
    );
    assert.deepEqual(QLt("/plan open", { advertised: [{ name: "plan" }], advertisedIsKept: false }), {
      kind: "plan",
      args: "open",
    });
  });
  it("remote-control：applies + yieldsToAnyAdvertised", () => {
    assert.deepEqual(QLt("/rc", { remoteControlOffered: true }), { kind: "remote-control" });
    assert.equal(QLt("/rc", base), undefined);
    assert.equal(
      QLt("/rc", { remoteControlOffered: true, advertised: [{ name: "rc" }] }),
      undefined,
    );
  });
  it("login/logout：offered 读取", () => {
    assert.deepEqual(QLt("/login", { signInOffered: true }), { kind: "account", name: "login", offered: true });
    assert.deepEqual(QLt("/login", base), { kind: "account", name: "login", offered: false });
    assert.deepEqual(QLt("/logout", { loginActionsOffered: true }), { kind: "account", name: "logout", offered: true });
  });
  it("sandbox：open / exclude 引号剥离 / 非法参数", () => {
    assert.deepEqual(QLt("/sandbox", base), { kind: "sandbox", action: { kind: "open" } });
    assert.deepEqual(QLt('/sandbox exclude "rm -rf /tmp/x"', base), {
      kind: "sandbox",
      action: { kind: "exclude", pattern: "rm -rf /tmp/x" },
    });
    assert.equal(QLt("/sandbox nonsense", base), undefined);
  });
  it("btw：ignoreCase", () => {
    assert.deepEqual(QLt("/btw hi there", base), { kind: "side-question", question: "hi there" });
    assert.deepEqual(QLt("/BTW hi", base), { kind: "side-question", question: "hi" });
  });
  it("Ob 系：registry 命中 → dialog；model 受 permissionRequestPending 抑制", () => {
    assert.equal(QLt("/mcp", base), undefined);
    assert.deepEqual(QLt("/mcp", { registry: { getCommand: (id) => (id === "mcp-config" ? {} : undefined) } }), {
      kind: "dialog",
      id: "mcp-config",
    });
    assert.equal(
      QLt("/model", { registry: { getCommand: () => ({}) }, permissionRequestPending: true }),
      undefined,
    );
    assert.deepEqual(QLt("/model", { registry: { getCommand: () => ({}) }, permissionRequestPending: false }), {
      kind: "dialog",
      id: "model",
    });
  });
  it("非 slash → undefined；未知命令 → undefined", () => {
    assert.equal(QLt("hello", base), undefined);
    assert.equal(QLt("/nope", base), undefined);
  });
});

describe("LIt / pW 非 slash 门控", () => {
  it("pW：非 builtin 表内 _8n 命中", () => {
    assert.equal(pW([{ name: "mcp" }], "mcp"), true);
    assert.equal(pW([{ name: "other" }], "mcp"), false);
  });
  it("LIt：alias 覆盖 builtin 名 → 允许原文发送", () => {
    const adv = [{ name: "mytool", builtin: true }, { name: "mymcp", aliases: ["ls"] }];
    assert.equal(LIt(adv, "/ls -la"), true);
    assert.equal(LIt(undefined, "/ls -la"), false);
    assert.equal(LIt(adv, "ls -la"), false);
  });
});

describe("文案 NIt / gp", () => {
  it("NIt", () => {
    assert.equal(NIt("login"), "/login isn't available in this environment.");
  });
  it("gp 三分支", () => {
    assert.equal(gp("output", "that X was added"), "Claude Code's reply was too large to confirm that X was added");
    assert.equal(gp("timeout", "it"), "Claude Code took too long to confirm it");
    assert.equal(gp("unexpected", "it"), "Claude Code stopped unexpectedly before it could confirm it");
  });
});

describe("复制栈", () => {
  const row = (text: string, extra: Record<string, unknown> = {}): unknown => ({
    type: "assistant",
    content: [{ content: { type: "text", text } }],
    ...extra,
  });
  it("iLe 判定", () => {
    assert.equal(iLe(row("x")), true);
    assert.equal(iLe(row("x", { isSynthetic: true })), false);
    assert.equal(iLe(row("x", { parentToolUseId: "t1" })), false);
    assert.equal(iLe({ type: "assistant", content: [{ isPartial: true }] }), false);
    assert.equal(iLe(undefined), false);
  });
  it("bW 剥离 cc-memory 标签（只剥标签不剥内容，原版语义）", () => {
    assert.equal(bW("a<cc-memory>secret</cc-memory>b"), "asecretb");
    assert.equal(bW("<CCMEMORY x=1>z</CCMEMORY>"), "z");
    assert.equal(jLt([{ type: "text", text: "a" }, { type: "tool_use" }, { type: "text", text: "b" }]), "a\n\nb");
  });
  it("GEn：从尾取，cap 20", () => {
    const rows = Array.from({ length: 25 }, (_x, i) => row(`m${i}`));
    const got = GEn(rows, undefined);
    assert.equal(got.length, qEn);
    assert.equal(got[0], "m24");
    assert.equal(got[qEn - 1], "m5");
  });
  it("ZEn：空/用法/越界/正常", () => {
    assert.deepEqual(ZEn("", [], undefined), { notice: "No assistant message to copy" });
    const rows = [row("hello"), row("world")];
    assert.equal(ZEn("0", rows, undefined).notice, "Usage: /copy [N] where N is 1 (latest), 2, 3, … Got: 0");
    assert.equal(ZEn("9", rows, undefined).notice, "Only 2 assistant messages available to copy");
    const ok = ZEn("2", rows, undefined);
    assert.equal(ok.text, "hello"); // GEn 从尾取（newest-first）：N=2 → 次新
    assert.equal(ok.notice, "Copied to clipboard (5 characters, 1 line)");
    const ok1 = ZEn("", rows, undefined);
    assert.equal(ok1.text, "world"); // 默认取最新一条
  });
  it("ZEn：plugin 检查中 → KEn 占位", () => {
    const surface = { rowAsShown: () => undefined, rowFromPlugins: () => ({}) };
    assert.deepEqual(ZEn("", [row("x")], surface), { notice: KEn });
  });
});
