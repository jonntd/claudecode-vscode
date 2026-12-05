#!/usr/bin/env node
/**
 * doc-lint —— 把原 AGENTS.md 文字规则机械化的门禁（gate 0，挂进 run-tests.mjs 第 0 步）。
 *
 * 强制的规则（原为自然语言，现可执行；违反即门禁红）：
 *   E1 测试注册：webview-src/test/*.test.ts 必须登记进 run-tests.mjs 的 entry 清单
 *      （原 §2「新测试文件注册」——漏登记 = 门禁静默不跑它）。
 *   E2 CSS 一致性：webview/index.css 必须与 index.original.css 逐字节一致
 *      （原 §5 第 ③ 步「CSS 恢复保险」——build:webview 后忘 cp 会部署漂移 CSS）。
 *   E3 产物新鲜度：源文件（webview-src 非测试源 / src）任何一处 mtime 晚于对应构建产物
 *      即判陈旧（原 §5「顺序铁律」/§7.1「查在途」——门禁预检会拿旧包测新源）。
 *
 * 用法：node scripts/doc-lint.mjs [--skip-staleness]
 */

import { readdirSync, statSync, readFileSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

/** 与 git HEAD 版本逐字节相同则不算陈旧(IDE/并发会话无改动触碰 mtime 的误报防护;
 *  内容真有差异的源文件仍判陈旧)。git 不可用或文件未跟踪时保守按 mtime 判。 */
function identicalToHead(relPath, absPath) {
  try {
    const head = execFileSync("git", ["show", `HEAD:restored/${relPath}`], { encoding: "buffer", cwd: ROOT });
    return createHash("sha256").update(readFileSync(absPath)).digest("hex")
      === createHash("sha256").update(head).digest("hex");
  } catch {
    return false;
  }
}

const ROOT = new URL("..", import.meta.url).pathname;
const problems = [];

// ---- E1: 测试文件必须登记进 entry 清单 ----
{
  const testDir = join(ROOT, "webview-src/test");
  const testFiles = readdirSync(testDir)
    .filter((f) => /\.(test)\.(ts|tsx)$/.test(f))
    .sort();
  const runnerSrc = readFileSync(join(ROOT, "scripts/run-tests.mjs"), "utf8");
  // 显式退役豁免：老测试被后续测试合并取代但保留存档时，登记在此（文件需带头注释说明被谁取代）。
  // 必须逐项列名——不能用 mtime/`git log` 之类的启发式：CI 新鲜检出时所有文件 mtime
  // 都是检出时刻，启发式会把整批档案误报为"未登记"（2026-12-05 v2.1.317 发布 CI 实测）。
  const RETIRED = new Set([
    // 2026-11-16 批次 recovered-*：语义已并入 audit2-* 与 store-* 系列，保留作锚点档案
    "recovered-AMt.test.ts",
    "recovered-AuthScreen.test.ts",
    "recovered-BMt.test.ts",
    "recovered-DMt.test.ts",
    "recovered-DPt.test.ts",
    "recovered-EditPencilHintIcon.test.ts",
    "recovered-GMn.test.ts",
    "recovered-HistoryIcon.test.ts",
    "recovered-IPt.test.ts",
    "recovered-LearnClaudeCodeIcon.test.ts",
    "recovered-McpActionLink.test.ts",
    "recovered-McpRemoveControl.test.ts",
    "recovered-McpServerFilterInput.test.ts",
    "recovered-MilestoneToastPopover.test.ts",
    "recovered-NewSessionIcon.test.ts",
    "recovered-Popover.test.ts",
    "recovered-RepoMismatchDialog.test.ts",
    "recovered-SessionList.test.ts",
    "recovered-SessionStatusChip.test.ts",
    "recovered-SessionsDialog.test.ts",
    "recovered-TPt.test.ts",
    "recovered-TeleportBranchDialog.test.ts",
    "recovered-TeleportingView.test.ts",
    "recovered-WorktreeIcon.test.ts",
    "recovered-Y7.test.ts",
    "recovered-ZRe.test.tsx",
    "recovered-createErrorReporter.test.ts",
    "recovered-createGroup.test.ts",
    "recovered-createStateChangeReporter.test.ts",
    "recovered-deleteGroup.test.ts",
    "recovered-fPt.test.ts",
    "recovered-findSessionSeed.test.ts",
    "recovered-gPt.test.ts",
    "recovered-getNextMilestone.test.ts",
    "recovered-gy.test.ts",
    "recovered-handleTeleportBranchClose.test.ts",
    "recovered-logHeaderStateWarning.test.ts",
    "recovered-mPt.test.ts",
    "recovered-moveMembersToGroup.test.ts",
    "recovered-normalizeGroups.test.ts",
    "recovered-r7e.test.ts",
    "recovered-rMt.test.ts",
    "recovered-registerAuthCommands.test.ts",
    "recovered-renameGroup.test.ts",
    "recovered-runTracked.test.ts",
    "recovered-sMt.test.ts",
    "recovered-subscribeMilestoneToast.test.ts",
    "recovered-tMt.test.ts",
    "recovered-toggleGroupCollapse.test.ts",
    "recovered-wPt.test.ts",
    "recovered-xPt.test.ts",
    "recovered-yPt.test.ts",
    "store-outputStyle.test.ts",
  ]);
  const missing = testFiles.filter(
    (f) => !RETIRED.has(f) && !runnerSrc.includes(`import "./${f.replace(/\.(ts|tsx)$/, "")}";`)
  );
  if (missing.length > 0) {
    problems.push(
      `E1 未登记进 run-tests.mjs entry 清单（门禁不会跑它们；若系退役档案请加入 doc-lint RETIRED 并在文件头注明被谁取代）:\n  ${missing.map((f) => `webview-src/test/${f}`).join("\n  ")}`
    );
  }
}

// ---- E2: index.css 与 index.original.css 逐字节一致 ----
{
  const css = join(ROOT, "webview/index.css");
  const orig = join(ROOT, "webview/index.original.css");
  if (existsSync(css) && existsSync(orig)) {
    if (!css_buf_eq(css, orig)) {
      problems.push(
        "E2 webview/index.css 与 index.original.css 不一致——build:webview 后忘执行 cp webview/index.original.css webview/index.css"
      );
    }
  }
}

function css_buf_eq(a, b) {
  const A = readFileSync(a);
  const B = readFileSync(b);
  return A.equals(B);
}

// ---- E3: 产物新鲜度（源 mtime 晚于产物 = 陈旧） ----
if (!process.argv.includes("--skip-staleness")) {
  const pairs = [
    { bundle: join(ROOT, "out/extension.js"), srcDirs: ["src"], exclude: () => false, label: "out/extension.js" },
    {
      bundle: join(ROOT, "webview/index.js"),
      srcDirs: ["webview-src"],
      exclude: (f) => f.includes("/test/") || f === "entry.generated.ts",
      label: "webview/index.js",
    },
  ];
  for (const { bundle, srcDirs, exclude, label } of pairs) {
    if (!existsSync(bundle)) continue; // 未构建过不判
    const bundleMtime = statSync(bundle).mtimeMs;
    const newer = [];
    for (const dir of srcDirs) {
      walk(join(ROOT, dir), (p) => {
        if (exclude(p)) return;
        if (statSync(p).mtimeMs > bundleMtime) {
          const rel = relative(ROOT, p);
          if (!identicalToHead(rel, p)) newer.push(rel);
        }
      });
    }
    if (newer.length > 0) {
      problems.push(
        `E3 ${label} 陈旧——以下源文件比产物新（顺序铁律：先 npm run build:webview / npm run compile 再跑门禁）:\n  ${newer.slice(0, 10).join("\n  ")}${newer.length > 10 ? `\n  …共 ${newer.length} 个` : ""}`
      );
    }
  }
}

function walk(dir, cb) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, cb);
    else if (/\.(ts|tsx)$/.test(e.name)) cb(p);
  }
}

// ---- 汇总 ----
if (problems.length > 0) {
  console.error("❌ doc-lint 失败：\n");
  for (const p of problems) console.error("  " + p.replaceAll("\n", "\n  ") + "\n");
  process.exit(1);
}
const skippedStaleness = process.argv.includes("--skip-staleness");
console.log(
  skippedStaleness
    ? "✅ doc-lint（测试登记/CSS 一致性；产物新鲜度已按 --skip-staleness 跳过）"
    : "✅ doc-lint（测试登记/CSS 一致性/产物新鲜度）",
);
