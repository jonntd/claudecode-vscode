/**
 * i18n-engine.test —— 有意添加(用户定制,非 1:1;原版无 i18n):UI 中文显示层引擎钉死。
 *
 * 覆盖(engine.ts 纯函数面,不装 MutationObserver 保证进程干净退出):
 *   ① lookupUiString:精确命中 / 未知原样(null) / 弯引号归一(源码两种引号并存) /
 *      空白折叠(源 JSX 折叠语义) / 数字模式(相对时间、计数、上下文百分比)
 *   ② translateTextNode:首尾空白保留(拼接节点语义)、幂等(中文不再命中)
 *   ③ translateElementAttrs:placeholder/title/aria-label 翻译,未知属性原样
 *   ④ translateSubtree:普通文本翻译;pre/code 与 [data-engine-markdown] 跳过;
 *      textarea placeholder 属性照常翻译(属性跳过区仅 monaco/script/style)
 *   ⑤ 词典健全性:键值非空、值≠键、键首尾无空白、无重复键(重复键 tsc 亦拒,
 *      双保险防运行时静默覆盖);代表性词条钉死("New session"→"新建会话")
 *
 * 词典:zh.ts(键=英文原文,空白折叠+弯引号归一);引擎只做显示层替换,
 * 不碰出站载荷 —— 协议基线不受影响。
 */

import assert from "node:assert/strict";
import { test, describe } from "node:test";

import "./setup";
import {
  lookupUiString,
  normalizeUiKey,
  translateTextNode,
  translateElementAttrs,
  translateSubtree,
} from "../i18n/engine";
import { ZH_TEXT } from "../i18n/zh";

describe("i18n engine", () => {
  test("lookupUiString: 精确命中 / 未知 null / 弯引号归一 / 空白折叠", () => {
    assert.equal(lookupUiString("New session"), "新建会话");
    assert.equal(lookupUiString("  New session  "), "新建会话");
    assert.equal(lookupUiString("don't ask"), "不询问");
    assert.equal(lookupUiString("don\u2019t ask"), "不询问"); // 弯引号源码 → 直引号键
    assert.equal(lookupUiString("Loading…"), "加载中…");
    assert.equal(lookupUiString("totally-unknown-string"), null);
    assert.equal(lookupUiString("   "), null);
    assert.equal(lookupUiString("x".repeat(200)), null);
  });

  test("normalizeUiKey: 空白折叠 + 弯单/双引号归直引号 + HTML 实体 + 去首尾空白", () => {
    assert.equal(normalizeUiKey("  a  b\tc\n "), "a b c");
    assert.equal(normalizeUiKey("don\u2019t ask"), "don't ask");
    assert.equal(normalizeUiKey("\u201cAlways\u201d"), "\"Always\"");
    assert.equal(normalizeUiKey("Account &amp; usage"), "Account & usage");
  });

  test("lookupUiString: 冒号/括号/三句点脱敏降级匹配", () => {
    assert.equal(lookupUiString("Status:"), "状态:");
    assert.equal(lookupUiString("(unchanged)"), "(未更改)");
    assert.equal(lookupUiString("Account &amp; usage"), "账户与用量");
    assert.equal(lookupUiString("Loading..."), "加载中…");
  });

  test("数字/相对时间模式", () => {
    assert.equal(lookupUiString("3m ago"), "3 分钟前");
    assert.equal(lookupUiString("2h ago"), "2 小时前");
    assert.equal(lookupUiString("5 days ago"), "5 天前");
    assert.equal(lookupUiString("Found 3 files"), "找到 3 个文件");
    assert.equal(lookupUiString("42% context used — click to compact"), "已用 42% 上下文 — 点击压缩");
    assert.equal(lookupUiString("12 min left."), "剩 12 分钟。");
  });

  test("translateTextNode: 首尾空白保留 + 幂等", () => {
    const t = document.createTextNode(" New session ");
    assert.equal(translateTextNode(t), true);
    assert.equal(t.nodeValue, " 新建会话 ");
    // 幂等:中文不在词典键集,第二遍不动
    assert.equal(translateTextNode(t), false);
    assert.equal(t.nodeValue, " 新建会话 ");
    // 未知文本不动
    const u = document.createTextNode("user prose paragraph");
    assert.equal(translateTextNode(u), false);
    assert.equal(u.nodeValue, "user prose paragraph");
  });

  test("translateElementAttrs: placeholder/title/aria-label 翻译", () => {
    const el = document.createElement("input");
    el.setAttribute("placeholder", "Search sessions…");
    el.setAttribute("title", "Copy error");
    el.setAttribute("aria-label", "Message input");
    el.setAttribute("data-id", "keep-me");
    assert.equal(translateElementAttrs(el), true);
    assert.equal(el.getAttribute("placeholder"), "搜索会话…");
    assert.equal(el.getAttribute("title"), "复制错误");
    assert.equal(el.getAttribute("aria-label"), "消息输入");
    assert.equal(el.getAttribute("data-id"), "keep-me"); // 非展示属性不动
  });

  test("translateSubtree: 普通文本翻,pre/code 与 data-engine-markdown 跳,textarea placeholder 照翻", () => {
    const root = document.createElement("div");
    root.innerHTML =
      '<button>New session</button>' +
      "<pre>Copy</pre><code>Copy</code>" +
      '<div data-engine-markdown="">Try again</div>' +
      '<textarea placeholder="Filter commands…"></textarea>';
    const changed = translateSubtree(root);
    const btn = root.querySelector("button")!;
    assert.equal(btn.textContent, "新建会话");
    assert.equal(root.querySelector("pre")!.textContent, "Copy"); // 代码区不动
    assert.equal(root.querySelector("code")!.textContent, "Copy");
    assert.equal(root.querySelector("[data-engine-markdown]")!.textContent, "Try again"); // 引擎转写正文不动
    const ta = root.querySelector("textarea")!;
    assert.equal(ta.getAttribute("placeholder"), "筛选命令…"); // 属性照翻
    assert.ok(changed >= 2);
    // 幂等:再跑一遍不再有改动
    assert.equal(translateSubtree(root), 0);
  });

  test("词典健全性:键值非空 / 值≠键 / 键已归一(无首尾空白、无换行)", () => {
    const keys = Object.keys(ZH_TEXT);
    assert.ok(keys.length > 500, `词典规模应 >500,实际 ${keys.length}`);
    for (const k of keys) {
      const v = ZH_TEXT[k];
      assert.ok(v && v.trim().length > 0, `空值: ${k}`);
      assert.notEqual(v, k, `值等于键(等于没翻): ${k}`);
      assert.equal(k, normalizeUiKey(k), `键未归一(引擎查不到): ${JSON.stringify(k)}`);
    }
  });

  test("代表性词条钉死(防词典意外损坏)", () => {
    assert.equal(ZH_TEXT["New session"], "新建会话");
    assert.equal(ZH_TEXT["Copy error"], "复制错误");
    assert.equal(ZH_TEXT["Try again"], "重试");
    assert.equal(ZH_TEXT["Archive session"], "归档会话");
    assert.equal(ZH_TEXT["Yes, allow"], "是,允许");
    assert.equal(ZH_TEXT["Waiting for your permission"], "等待你的许可");
    assert.equal(ZH_TEXT["Reply to Claude"], "回复 Claude");
    assert.equal(lookupUiString("Working..."), "工作中…");
    assert.equal(lookupUiString("Discombobulating..."), "梳理中…");
    assert.equal(lookupUiString("4 lines selected"), "已选中 4 行");
  });
});
