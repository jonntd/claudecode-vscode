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
 *   E4 placeholders.tsx 纯 barrel（防双真身与模块初始化环）。
 *   E5 src-tests 不得依赖 webview-src / gitignore 的原版参照件（CI 会红）。
 *   E6 文档引用完整性：AGENTS.md / README / 脚本头注释里点名的 scripts/*、webview-src/test/*、
 *      src-tests/* 必须真实存在（脚本改名/测试删除后散文照旧 = 代理按旧路径乱跑）。
 *   E7 有意差异登记表：见 src-tests/intentionalDivergences.test.ts（数据 + 断言，取代散文清单）。
 *   E8 易漂移计数：README / 脚本头注释不得硬编码门禁数或测试总数（数字只能由运行时输出）。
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

// ---- E1b: entry 清单不得指向不存在的文件（反向腐烂：登记了但文件没了 → 整包 esbuild 失败） ----
{
  const testDir = join(ROOT, "webview-src/test");
  const runnerSrc = readFileSync(join(ROOT, "scripts/run-tests.mjs"), "utf8");
  const registered = [...runnerSrc.matchAll(/import "\.\/([^"]+)";/g)].map((m) => m[1]);
  const stale = registered.filter(
    (n) => !existsSync(join(testDir, `${n}.ts`)) && !existsSync(join(testDir, `${n}.tsx`)),
  );
  if (stale.length > 0) {
    problems.push(
      `E1b run-tests.mjs entry 清单指向不存在的测试文件（整包 esbuild 会失败，一个测试都跑不了）:\n  ${stale.map((n) => `webview-src/test/${n}.ts(x)`).join("\n  ")}`,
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

// ---- E4: placeholders.tsx 纯 barrel 守卫（防双真身与 ChatComposer 初始化环） ----
{
  const placeholdersPath = join(ROOT, "webview-src/components/placeholders.tsx");
  if (existsSync(placeholdersPath)) {
    const src = readFileSync(placeholdersPath, "utf8");
    const runtimeSrc = src.replace(/export\s+type\s*\{[\s\S]*?\}\s*from\s*["']\.\/ChatComposer["']\s*;?/g, "");
    if (/from\s+["']\.\/ChatComposer["']/.test(runtimeSrc)) {
      problems.push("E4 webview-src/components/placeholders.tsx 禁止运行时引用 ./ChatComposer（会形成模块初始化环，请直接 import from './ChatComposer'）");
    }
    if (/^\s*export\s+(?:async\s+)?(?:function|class)\s+/m.test(src)) {
      problems.push("E4 webview-src/components/placeholders.tsx 必须是纯 barrel（禁止在其中定义 function/class 实现，防止双真身）");
    }
  }
}

// ---- E5: src-tests 隔离守卫（CI 不含 webview-src 依赖与 gitignore 原版对照件） ----
{
  const srcTestsDir = join(ROOT, "src-tests");
  if (existsSync(srcTestsDir)) {
    const offenders = [];
    for (const f of readdirSync(srcTestsDir).filter((n) => /\.test\.ts$/.test(n))) {
      const content = readFileSync(join(srcTestsDir, f), "utf8");
      // 只禁止真实依赖：import/require webview-src 模块（会拉进 React/DOM 依赖），
      // 或读取 gitignore 的原版参照件（CI 检出里不存在）。
      // 注意：数据字符串里出现 "webview-src/xxx.tsx"（如登记表校验路径存在性）不是依赖，
      // 曾被旧版正则误报——精确到 import/require/readFileSync 调用形态。
      const dependsOnWebview =
        /(?:from\s*|require\(\s*|import\(\s*|import\s+)["'][^"']*webview-src\//.test(content);
      const readsIgnoredBundle = /readFileSync\([^)]*["'][^"']*(?:index\.pretty\.js|index\.original\.)/.test(
        content,
      );
      if (dependsOnWebview || readsIgnoredBundle) {
        offenders.push(`src-tests/${f}`);
      }
    }
    if (offenders.length > 0) {
      problems.push(`E5 src-tests 禁止依赖 webview-src/ 或 gitignore 原版对照件（CI 会红）:\n  ${offenders.join("\n  ")}`);
    }
  }
}

// ---- E6: 文档引用完整性（点名的脚本/测试必须存在） ----
{
  const docs = [join(ROOT, "../AGENTS.md"), join(ROOT, "README.md")];
  // 脚本头注释同样是面向代理的文本：一并校验，防止注释里的路径腐烂。
  const scriptsDir = join(ROOT, "scripts");
  for (const f of readdirSync(scriptsDir)) {
    if (/\.(mjs|cjs|js)$/.test(f)) docs.push(join(scriptsDir, f));
  }
  // 生成物不落盘入库，引用它们不算腐烂。
  const GENERATED = new Set([
    "webview-src/test/entry.generated.ts",
    "src-tests/.entry.generated.ts",
  ]);
  // 只认反引号里的仓库内相对路径——散文里的外部仓库路径（如 "X 项目的 scripts/y.mjs"）
  // 不是本仓库文件，旧版无锚定正则曾把它误报为腐烂引用。
  const REF = /`(?:restored\/)?((?:scripts|webview-src\/test|src-tests)\/[A-Za-z0-9._@-]+\.(?:mjs|cjs|ts|tsx))`/g;
  const missingRefs = [];
  for (const doc of docs) {
    if (!existsSync(doc)) continue;
    const src = readFileSync(doc, "utf8");
    for (const m of src.matchAll(REF)) {
      const rel = m[1];
      if (GENERATED.has(rel)) continue;
      if (!existsSync(join(ROOT, rel))) {
        missingRefs.push(`${relative(ROOT, doc)} → ${rel}`);
      }
    }
  }
  if (missingRefs.length > 0) {
    problems.push(`E6 文档点名的文件不存在（脚本改名/测试删除后请同步文档）:\n  ${[...new Set(missingRefs)].join("\n  ")}`);
  }
}

// ---- E8: 易漂移计数（数字必须由运行时输出，不写进文档） ----
{
  const runnerSrc = readFileSync(join(ROOT, "scripts/run-tests.mjs"), "utf8");
  const actualGates = (runnerSrc.match(/^\s*step\(/gm) ?? []).length;
  const countDocs = [join(ROOT, "README.md")];
  const scriptsDir = join(ROOT, "scripts");
  for (const f of readdirSync(scriptsDir)) {
    if (/\.(mjs|cjs)$/.test(f)) countDocs.push(join(scriptsDir, f));
  }
  for (const doc of countDocs) {
    if (!existsSync(doc)) continue;
    const src = readFileSync(doc, "utf8");
    const gateClaim = src.match(/(\d+)\s*道门禁/);
    if (gateClaim && Number(gateClaim[1]) !== actualGates) {
      problems.push(
        `E8 ${relative(ROOT, doc)} 写着 ${gateClaim[1]} 道门禁，run-tests.mjs 实际 ${actualGates} 个 step()——删掉数字，改为引用运行时输出`,
      );
    }
    const testClaim = src.match(/(\d{3,})\+?\s*个?测试/);
    if (testClaim) {
      problems.push(
        `E8 ${relative(ROOT, doc)} 硬编码测试总数 ${testClaim[1]}（每加一个测试就漂移）——删掉数字`,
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
