/**
 * run-tests —— 全项目测试入口（npm run test）。
 *
 * 门控清单不在此转述：step() 调用本身就是清单，运行时会逐条打印，
 * 结尾汇总实际通过/失败数（文字清单曾与实际 step 数漂移，故删除）。
 *
 * 用法：node scripts/run-tests.mjs [--fast]（--fast 跳过覆盖率）
 */

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const ROOT = new URL("..", import.meta.url).pathname;
let failures = 0;
let gateCount = 0;

function step(name, fn) {
  gateCount++;
  process.stdout.write(`\n=== ${name} ===\n`);
  try {
    fn();
    process.stdout.write(`✅ ${name}\n`);
  } catch (error) {
    failures++;
    process.stdout.write(`❌ ${name}\n${error.stdout ?? ""}${error.message}\n`);
  }
}

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", ...opts });
  return { code: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

// ---- 0. doc-lint（测试登记/CSS 一致性/产物新鲜度——原 AGENTS.md 文字规则的机械化）----
step("doc-lint（测试登记/CSS 一致性/产物新鲜度）", () => {
  const r = run("node", ["scripts/doc-lint.mjs"]);
  if (r.code !== 0) throw new Error(r.stdout || "doc-lint 失败");
});

// ---- 1. 后端 tsc ----
step("后端 tsc（src/ 0 错误）", () => {
  const r = run("npx", ["tsc", "--noEmit"]);
  const errors = r.stdout.split("\n").filter((l) => l.includes("error TS"));
  if (errors.length > 0) throw new Error(`${errors.length} 个错误:\n${errors.slice(0, 15).join("\n")}`);
});

// ---- 2. webview tsc ----
step("webview tsc（webview-src/ 0 错误）", () => {
  const r = run("npx", ["tsc", "-p", "webview-src/tsconfig.json", "--noEmit"]);
  // 2026-11-15：摘除 PluginsDialog.tsx 错误过滤——此前它会静默吞掉该文件
  // 的全部类型错误（false-green）。若 PluginsDialog 今后真报错应在源码修，
  // 而非在门禁里豁免。当前该文件 0 错，过滤摘除不改变通过判定。
  const errors = r.stdout.split("\n").filter((l) => l.includes("error TS"));
  if (errors.length > 0) throw new Error(`${errors.length} 个错误:\n${errors.slice(0, 15).join("\n")}`);
});

// ---- 3. webview 渲染烟雾 + 协议功能 ----
step("webview 测试（渲染烟雾 + 协议桥 + 注册表）", () => {
  const outDir = mkdtempSync(join(tmpdir(), "wv-test-"));
  const entry = join(ROOT, "webview-src/test/entry.generated.ts");
  writeFileSync(
    entry,
    [
      'import "./setup";',
      'import "./smoke.test";',
      'import "./protocol.test";',
      'import "./connection.test";',
      'import "./pipeline.test";',
      'import "./announce.test";',
      'import "./engineTree.test";',
      'import "./overlay.test";',
      'import "./onboarding.test";',
      'import "./engineSurface.test";',
      'import "./engineEffectCleanup.test";',
      'import "./launchChannelRace.test";',
      'import "./engineSite.test";',
      'import "./recovered-bAt.test";',
      'import "./recovered-GRe.test";',
      'import "./engineSvg.test";',
      'import "./agentMap.test";',
      'import "./pastedContent.test";',
      'import "./timePattern.test";',
      'import "./permissionDiff.test";',
      'import "./textSanitize.test";',
      'import "./thinkingEstimate.test";',
      'import "./toolResolver.test";',
      'import "./refusalBanner.test";',
      'import "./slashCommands.test";',
      'import "./panelUsage.test";',
      'import "./store-sessionListShape.test";',
      'import "./store-openInEditor.test";',
      'import "./dropHint.test";',
      'import "./dragClickIntent.test";',
      'import "./permAttrs.test";',
      'import "./bookmark-history.test";',
      'import "./audit-fixes.test";',
      'import "./recovered-McpAddServerForm.test";', // 2026-12-05 修复导入顺序(setup 先于 react)后首次门禁绿,补登记
      'import "./round19-ope.test";',
      'import "./round19-external-link.test";',
      'import "./audit2-permission.test";',
      'import "./audit2-banners.test";',
      'import "./audit2-toolcard.test";',
      'import "./audit2-contentblock.test";',
      'import "./audit2-shell.test";',
      'import "./audit2-sidebar.test";',
      'import "./audit2-agentmap.test";',
      'import "./audit2-proto.test";',
      'import "./audit2-mrow-engine.test";',
      'import "./audit2-nlt-ole.test";',
      'import "./audit2-toolcard-pair.test";',
      'import "./audit2-o9n.test";',
      'import "./audit2-store-tail.test";',
      'import "./filesWithChanges.test";',
      'import "./providersDomain.test";', // 有意添加(非原版):模型供应商领域层(批次 1)
      'import "./providersProxy.test";', // 有意添加(非原版):协议翻译代理(批次 2)
      'import "./providersUi.test";', // 有意添加(非原版):供应商管理 UI+门面契约(批次 3)
      'import "./i18n-engine.test";', // 有意添加(非原版):UI 中文显示层引擎钉死
      'import "./store-usage-cache.test";', // 缓存命中去重与历史回放钉死
      'import "./fileCheckpointReview.test";', // 真实文件快照与 Hunk 审阅 Undo/Redo 钉死
      'import "./cds-uiux-polish.test";', // open-claude-ui 黑曜金主题、Scroll-Driven、上下文阈值、beforematch 钉死
      'import "./polish-round.test";', // 工程打磨轮次回归钉死
    ].join("\n"),
  );
  esbuild.buildSync({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    jsx: "automatic",
    loader: { ".tsx": "tsx", ".ts": "ts" },
    outfile: join(ROOT, ".test-bundle.cjs"),
    external: ["jsdom"],
    logLevel: "silent",
  });
  // 第 44 轮 patch1（createSession await opened @200352）测试适配：boot 激活拍
  // （flushBootSession/init 应答定时器）进入各测试前提后，本节 wall-clock 由
  // ~90s 涨至 ~100-125s（434 tests），120s 预算临界抖动 → 300s（实测 100s 全绿）。
  // maxBuffer 1MB → 16MB：setup 默认宿主桩的 init 应答经 window 广播，entry 合包
  // 下存活连接监听众多 → "No handler for response" 噪声数千行（~800KB+），默认
  // maxBuffer 打满即杀子进程（假红）。
  const t0 = Date.now();
  const r = run(process.execPath, ["--test", join(ROOT, ".test-bundle.cjs")], { timeout: 300000, maxBuffer: 16 * 1024 * 1024 });
  rmSync(entry, { force: true });
  rmSync(join(ROOT, ".test-bundle.cjs"), { force: true });
    if (r.code !== 0) {
    throw new Error(`node --test 退出码 ${r.code}\n${(r.stdout + r.stderr).slice(-4000)}`);
  }
  // 拖尾定时器检查(2026-12-05 消融实验发现):测试全绿但事件循环被未清理的
  // ~90s 定时器挂住(独立单文件实测 90.46s×3 例)。历史先例:同类拖尾曾把门禁
  // 预算从 120s 逼到 300s。整包 wall > 180s = 有测试泄漏定时器,红。
  const wall = Date.now() - t0;
  if (wall > 180000) {
    throw new Error(`webview 测试拖尾:整包 ${Math.round(wall / 1000)}s(>180s)——有测试持有未清理的长定时器,逐文件二分定位`);
  }
  process.stdout.write((r.stdout.split("\n").filter((l) => /tests|pass|fail/.test(l)).slice(-8).join("\n")) + "\n");
});

// ---- 3.5 webview 运行时烟雾（jsdom 加载真实 bundle,防全局缺失类崩溃出货）----
step("webview 运行时烟雾（bundle 真实启动）", () => {
  const r = run(process.execPath, ["scripts/webview-runtime-smoke.cjs"], { timeout: 60000 });
  if (r.code !== 0) throw new Error(`webview runtime smoke failed\n${(r.stdout + r.stderr).slice(-1500)}`);
  process.stdout.write((r.stdout.match(/\[webview-runtime-smoke\].*/)?.[0] ?? "") + "\n");
});

// ---- 3.6 全形状对话回放扫描（真实 bundle 逐场景回放,断言零崩溃——
//      第二十四轮 useSignals 崩溃类的系统性门禁;场景库 replay-scenarios.json 数据驱动）----
step("webview 回放扫描（全形状对话零崩溃）", () => {
  const r = run(process.execPath, ["scripts/webview-replay-scenarios.cjs"], { timeout: 120000 });
  if (r.code !== 0) throw new Error(`replay scenarios failed\n${(r.stdout + r.stderr).slice(-2000)}`);
  process.stdout.write((r.stdout.match(/\[replay-scenario\] 全部.*/)?.[0] ?? "") + "\n");
});

// ---- 4. 后端单元测试 + 产物一致性 ----
// 2026-12-05：此门此前是空转桩（只判路径存在 + 两条产物字符串断言），135k 行
// 宿主代码零单元测试。现改为真实执行 src-tests/*.test.ts（自动发现，无需登记）：
// 纯函数契约（锁文件解析/脱敏/权限规则）在改动时即红，不必等真机。
step("后端单元测试 + 产物一致性", () => {
  const r = run(process.execPath, ["scripts/run-backend-tests.mjs"], { timeout: 180000 });
  if (r.code !== 0) throw new Error(`后端单元测试失败\n${(r.stdout + r.stderr).slice(-4000)}`);
  process.stdout.write(r.stdout.trim().split("\n").slice(-4).join("\n") + "\n");

  // 产物一致性：protocol.test 测的旧协议桥 createProtocolHandler 必须不在发布产物
  // out/extension.js 里（真实请求走 src/bridge/cliBridgeManager.ts），否则
  // 契约守卫挂在死路径、真机裸透传（曾致 list_plugins/list_marketplaces
  // 无映射直接下发）。
  const out = readFileSync(join(ROOT, "out/extension.js"), "utf8");
  if (out.includes("createProtocolHandler")) {
    throw new Error("out/extension.js 含旧协议桥 createProtocolHandler：发布产物混入死桥，protocol.test 在测不发布代码");
  }
  if (!out.includes("mapInstalledPlugin")) {
    throw new Error("out/extension.js 缺 mapInstalledPlugin：插件映射器未接进产物，list_plugins 会裸透传");
  }
});

// ---- 5. 激活预检 + 端到端协议验证（默认执行；--skip-preflight 显式跳过）----
// 零依赖 Node 脚本：stub vscode 驱动 out/extension.js 的真实 activate()，
// 并驱动 webview 协议（init/sessions/plugins/permission/hooks/git + 活 CLI 会话查询）。
// 真实 CLI 会话会写入 e2e 项目目录的会话文件、读取真实 settings/auth ——
// 2026-11-15 起默认跑（此前的 --preflight 可选门把最强验证排除在默认外）。
if (!process.argv.includes("--skip-preflight")) {
  step("激活预检 + 端到端协议验证（out/extension.js 真实 activate + 活会话查询）", () => {
    const r = run(process.execPath, ["scripts/activation-preflight.cjs"], { timeout: 180000, env: { ...process.env, EXT_DIR: process.cwd() } });
    const tail = (r.stdout + r.stderr).split("\n").filter((l) => /PREFLIGHT|E2E|FAILED|Error|write.paths|write-path/.test(l)).slice(-10).join("\n");
    if (r.code !== 0) throw new Error(`预检失败（退出码 ${r.code}）\n${tail}`);
    if (!r.stdout.includes("[E2E-PHASE5 PASS]")) throw new Error(`预检未完成全部阶段\n${tail}`);
    process.stdout.write(tail + "\n");
  });
}

// ---- 5.5 协议载荷键名对拍 + useSignals 静态禁令 ----
step("协议键名对拍 + useSignals 定义域", () => {
  // 载荷键名对拍：webview-src/connection.ts 的 sendRequest 键名 vs 宿主
  // dispatch 读取——曾漏出 show_notification(kind→severity)、set_thinking_level
  // (level→thinkingLevel)、remove_marketplace(name→marketplaceId) 等漂移，
  // 全部在 store 面 `as never` 下编译期全盲。脚本逐类型对拍（正则近似，宿主用
  // envelope.request.X 读取的会误报 info 但 flag 后人工复核）。
  const audit = run(process.execPath, ["tools/audit-protocol-keys.mjs"]);
  if (audit.code !== 0) {
    // 已知正则误报集合（宿主用 envelope.request.X 读取，脚本抓不到）
    const noise = [
      "add_mcp_server", "remove_mcp_server", "show_notification",
      "new_conversation_tab", "open_in_editor", "rewind_code",
    ];
    const realFlags = audit.stdout
      .split("\n")
      .filter((l) => l.startsWith("[FLAG]"))
      .filter((l) => !noise.some((n) => l.includes(n)));
    if (realFlags.length > 0) {
      throw new Error(`协议键名漂移（${realFlags.length} 处）：\n${realFlags.join("\n")}`);
    }
  }
  // useSignals 静态禁令：真身在 store.ts（StoreSignal 追踪 + force）。曾有人把
  // useSignals 定义在 placeholders.tsx（no-op）导致 SessionList/RewindDialog 等
  // 无订阅不随信号重渲。禁止在 store.ts 之外任何 .ts/.tsx 定义 useSignals
  // （declare 是 ambient 类型声明，不算定义）。
  const grepContent = spawnSync("grep", ["-rn", "export function useSignals", "webview-src", "--include=*.ts", "--include=*.tsx"], { cwd: ROOT, encoding: "utf8" });
  const offenders = (grepContent.stdout || "").trim().split("\n").filter(Boolean)
    .map((l) => l.split(":")[0]).filter((f) => f !== "webview-src/store.ts");
  if (offenders.length > 0) throw new Error(`useSignals 被定义在非 store.ts 文件：${[...new Set(offenders)].join(", ")}`);
});

// ---- 5. 活类覆盖率 ----
if (!process.argv.includes("--fast")) {
  step("活类覆盖率 ≥ 90%", () => {
    const script = `
import re, glob
css = open('webview/index.css', errors='replace').read()
css_classes = set(re.findall(r'\\.([a-zA-Z_][a-zA-Z0-9]*_[A-Za-z0-9_-]{6})\\b', css))
orig = open('webview/index.original.js', errors='replace').read()
orig_refs = set(c for c in css_classes if c in orig)
refs = set()
for f in glob.glob('webview-src/**/*.tsx', recursive=True) + glob.glob('webview-src/*.ts'):
    refs |= set(re.findall(r'"([a-zA-Z_][a-zA-Z0-9]*_[A-Za-z0-9_-]{6})"', open(f, errors='replace').read()))
cov = len(refs & orig_refs)
pct = cov * 100 // max(len(orig_refs), 1)
print(f"COVERAGE: {cov}/{len(orig_refs)} ({pct}%)")
assert pct >= 90, f"coverage {pct}% < 90%"
`;
    const r = run("python3", ["-c", script], { timeout: 120000 });
    // esbuild webview 构建覆盖 index.css → 从 index.original.css 恢复
    const origCss = join(ROOT, "webview", "index.original.css");
    if (require("fs").existsSync(origCss)) require("fs").copyFileSync(origCss, join(ROOT, "webview", "index.css"));
    if (r.code !== 0) throw new Error(r.stdout + r.stderr);
    process.stdout.write((r.stdout.match(/COVERAGE:.*/)?.[0] ?? "") + "\n");
  });
}

process.stdout.write(`\n${failures === 0 ? "✅ 全部门控通过" : `❌ ${failures} 个门控失败`}\n`);
process.stdout.write(`   实际执行门控数: ${gateCount}（文字清单已删除，此行为唯一事实来源）\n`);
process.exit(failures === 0 ? 0 : 1);
