#!/usr/bin/env node
/**
 * release —— 把原 AGENTS.md §5「构建与部署（顺序铁律）」机械化为单一编排脚本。
 *
 * 原文字规则要求代理按固定顺序执行 7 步、记住两处陷阱（CSS 恢复、重建先于门禁）；
 * 现在顺序由本脚本结构保证——步骤无法乱跑、陷阱由代码自执行：
 *   ① doc-lint --skip-staleness（测试登记/CSS 一致性）
 *   ② npm run build:webview          （--loader:.css=empty 不覆盖 CSS）
 *   ③ cp webview/index.original.css → webview/index.css   ← 陷阱自动执行
 *   ④ npm run compile
 *   ④.5 doc-lint（产物新鲜度 E3——必须放在构建之后，否则"改了源就发布不了"）
 *   ⑤ 部署三件套到所有已安装扩展目录（Antigravity / Trae CN，按"装了 webview/index.js"发现）
 *   ⑥ EXT_DIR 预检（期望 PREFLIGHT/E2E/E2E-PHASE5 三 PASS）
 *   ⑦ npx vsce package --no-dependencies
 *
 * 用法：
 *   node scripts/release.mjs                    # 全流程（含部署+预检+VSIX）
 *   node scripts/release.mjs --no-deploy        # 只构建到 ④（不部署不打包）
 *   node scripts/release.mjs --no-vsix          # 构建部署预检，跳过 VSIX
 *   node scripts/release.mjs --skip-preflight   # 跳过 ⑥（不推荐）
 */

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import os from "node:os";

const ROOT = new URL("..", import.meta.url).pathname;
const argv = process.argv.slice(2);
const flag = (f) => argv.includes(`--${f}`);

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: "inherit", ...opts });
  if (r.status !== 0) {
    console.error(`\n❌ 步骤失败（exit ${r.status}）: ${cmd} ${args.join(" ")}`);
    process.exit(r.status ?? 1);
  }
}

// ① 只跑 E1/E2（测试登记 / CSS 一致性）。
// 不能在这里跑 E3（产物新鲜度）：E3 的判据是"源比产物新即失败"，而本脚本的
// ②③④ 正是去重建产物——先跑 E3 会让"改了源就再也发布不了"（2026-12-05 实测
// 死锁）。E3 在 ④ 之后单独跑，那时产物已是新的。
console.log("=== ① doc-lint（E1 测试登记 / E2 CSS 一致性）===");
sh("node", ["scripts/doc-lint.mjs", "--skip-staleness"]);

console.log("=== ② build:webview ===");
sh("npm", ["run", "build:webview"]);

console.log("=== ③ CSS 恢复（index.original.css → index.css）===");
copyFileSync(join(ROOT, "webview/index.original.css"), join(ROOT, "webview/index.css"));

console.log("=== ④ compile（宿主 bundle）===");
sh("npm", ["run", "compile"]);

console.log("=== ④.5 doc-lint（E3 产物新鲜度）===");
sh("node", ["scripts/doc-lint.mjs"]);

if (flag("no-deploy")) {
  console.log("\n✅ 构建完成（--no-deploy：未部署）。");
  process.exit(0);
}

// 部署目标不靠目录名硬编码：目录名是安装时留下的（Antigravity 上是遗留的
// claude-restored.claude-code-restored-*，Trae 上是 gode-code.gode-code-*），
// 硬编码必然漏一个（第 17 轮真机事故：只同步了 Antigravity，用户看到的仍是旧包）。
// 这里与门禁测试同一条判据：凡是装了 webview/index.js 的非备份扩展目录，都是目标。
const IDE_EXT_ROOTS = [
  join(os.homedir(), ".antigravity-ide/extensions"),
  join(os.homedir(), ".trae-cn/extensions"),
];
function discoverDeployTargets() {
  const targets = [];
  for (const root of IDE_EXT_ROOTS) {
    if (!existsSync(root)) continue;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory() || /\.bak[-.]/.test(entry.name)) continue;
      const dir = join(root, entry.name);
      if (existsSync(join(dir, "webview/index.js"))) targets.push(dir);
    }
  }
  return targets;
}
const targets = discoverDeployTargets();
if (targets.length === 0) {
  console.log("⚠️ 未发现任何已安装的扩展目录（Antigravity / Trae CN）——跳过部署。");
}
for (const dir of targets) {
  if (!existsSync(dir)) {
    console.log(`⚠️ 跳过不存在的部署目录: ${dir}`);
    continue;
  }
  console.log(`=== ⑤ 部署 → ${dir} ===`);
  copyFileSync(join(ROOT, "webview/index.js"), join(dir, "webview/index.js"));
  copyFileSync(join(ROOT, "webview/index.css"), join(dir, "webview/index.css"));
  copyFileSync(join(ROOT, "out/extension.js"), join(dir, "out/extension.js"));
}

if (flag("skip-preflight")) {
  console.log("\n⚠️ --skip-preflight：预检已跳过（不推荐）。");
} else {
  for (const dir of targets) {
    if (!existsSync(dir)) continue;
    console.log(`=== ⑥ 预检 → ${dir} ===`);
    sh("node", ["scripts/activation-preflight.cjs"], { env: { ...process.env, EXT_DIR: dir } });
  }
}

if (flag("no-vsix")) {
  console.log("\n✅ 构建+部署+预检完成（--no-vsix）。提醒：部署后必须 reload window（面板是常驻上下文，原位换文件不影响已开面板）。");
  process.exit(0);
}

console.log("=== ⑦ VSIX 打包 ===");
sh("npx", ["vsce", "package", "--no-dependencies"]);
console.log("\n✅ 全流程完成。提醒：部署后必须 reload window（原版重载缓存击穿由 ?v=<摘要> 保证）。");
