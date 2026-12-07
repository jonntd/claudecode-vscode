/**
 * 有意差异登记表校验（原 AGENTS.md §7.4/§7.5 两段散文清单的机械化）。
 *
 * 散文清单的问题：文件被删/符号改名后清单照旧存在，审计员照着旧清单放行，
 * 或者反过来把有意差异当缺陷"修掉"。这里把清单变成数据 + 断言：
 *   - 每条 anchors 的 file 必须存在；
 *   - symbol 非空时必须在文件内容中出现（改名即红）；
 *   - id 唯一、why 非空（禁止空条目占位）。
 *
 * 本测试只读文件，不 import src/ 或 webview-src/，因此 CI 可跑（E5 约束）。
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Anchor = { file: string; symbol: string };
type Entry = { id: string; kind: string; why: string; anchors: Anchor[] };
type Registry = { entries: Entry[] };

const ROOT = process.cwd();
const REGISTRY = join(ROOT, "intentional-divergences.json");

describe("intentional-divergences.json（有意差异登记表）", () => {
  it("登记表存在且可解析", () => {
    assert.ok(existsSync(REGISTRY), "缺少 restored/intentional-divergences.json");
    const raw = readFileSync(REGISTRY, "utf8");
    const parsed = JSON.parse(raw) as Registry;
    assert.ok(Array.isArray(parsed.entries) && parsed.entries.length > 0, "entries 必须非空");
  });

  it("id 唯一、why 非空、anchors 非空", () => {
    const { entries } = JSON.parse(readFileSync(REGISTRY, "utf8")) as Registry;
    const ids = new Set<string>();
    for (const e of entries) {
      assert.ok(e.id && !ids.has(e.id), `id 重复或为空: ${e.id}`);
      ids.add(e.id);
      assert.ok((e.why ?? "").trim().length >= 8, `${e.id}: why 必须写明理由`);
      assert.ok(Array.isArray(e.anchors) && e.anchors.length > 0, `${e.id}: anchors 不能为空`);
    }
  });

  it("每条 anchor 的文件存在、符号仍在（改名/删除即红）", () => {
    const { entries } = JSON.parse(readFileSync(REGISTRY, "utf8")) as Registry;
    const problems: string[] = [];
    for (const e of entries) {
      for (const a of e.anchors) {
        const abs = join(ROOT, a.file);
        if (!existsSync(abs)) {
          problems.push(`${e.id}: 文件不存在 ${a.file}`);
          continue;
        }
        if (a.symbol && a.symbol.length > 0) {
          const src = readFileSync(abs, "utf8");
          if (!src.includes(a.symbol)) problems.push(`${e.id}: ${a.file} 中找不到符号 ${a.symbol}`);
        }
      }
    }
    assert.deepEqual(problems, [], `有意差异登记表已与代码漂移:\n${problems.join("\n")}`);
  });
});
