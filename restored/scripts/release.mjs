#!/usr/bin/env node
/**
 * release —— 把原 AGENTS.md §5「构建与部署（顺序铁律）」机械化为单一编排脚本。
 *
 * 原文字规则要求代理按固定顺序执行 7 步、记住两处陷阱（CSS 恢复、重建先于门禁）；
 * 现在顺序由本脚本结构保证——步骤无法乱跑、陷阱由代码自执行：
 *   ① doc-lint（测试登记/CSS 一致性/产物新鲜度）
 *   ② npm run build:webview          （--loader:.css=empty 不覆盖 CSS）
 *   ③ cp webview/index.original.css → webview/index.css   ← 陷阱自动执行
 *   ④ npm run compile
 *   ⑤ 部署三件套到 Antigravity 与 Trae CN 两个目录
 *   ⑥ EXT_DIR 预检（期望 PREFLIGHT/E2E/E2E-PHASE5 三 PASS）
 *   ⑦ npx vsce package --no-dependencies
 *
 * 用法：
 *   node scripts/release.mjs                    # 全流程（含部署+预检+VSIX）
 *   node scripts/release.mjs --no-deploy        # 只构建到 ④（不部署不打包）
 *   node scripts/release.mjs --no-vsix          # 构建部署预检，跳过 VSIX
 *   node scripts/release.mjs --skip-preflight   # 跳过 ⑥（不推荐）
 */

import { spawnSync, execSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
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

console.log("=== ① doc-lint ===");
sh("node", ["scripts/doc-lint.mjs"]);

console.log("=== ② build:webview ===");
sh("npm", ["run", "build:webview"]);

console.log("=== ③ CSS 恢复（index.original.css → index.css）===");
copyFileSync(join(ROOT, "webview/index.original.css"), join(ROOT, "webview/index.css"));

console.log("=== ④ compile（宿主 bundle）===");
sh("npm", ["run", "compile"]);

if (flag("no-deploy")) {
  console.log("\n✅ 构建完成（--no-deploy：未部署）。");
  process.exit(0);
}

const targets = [
  join(os.homedir(), ".antigravity-ide/extensions/claude-restored.claude-code-restored-2.1.317"),
  join(os.homedir(), ".trae-cn/extensions/claude-restored.claude-code-restored-2.1.317"),
];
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
