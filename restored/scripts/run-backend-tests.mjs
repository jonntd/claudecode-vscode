#!/usr/bin/env node
/**
 * run-backend-tests —— 宿主侧（src/）单元测试执行器。
 *
 * 为什么单独成脚本：
 *  - 这些测试只依赖 src/ 与 node 内置模块，不读 gitignore 的原版参照件
 *    （index.pretty.js 等），因此可以在 CI 里跑；完整门禁 run-tests.mjs
 *    的其余门（覆盖率/协议对拍）只能在本地跑。
 *  - 自动发现 src-tests/*.test.ts（按文件名排序，执行顺序确定），新增测试
 *    无需登记，避免"漏登记 = 静默不跑"。
 *
 * 流程：类型检查（测试本身必须编译）→ esbuild 打包 → node --test。
 *
 * 用法：node scripts/run-backend-tests.mjs [--skip-typecheck]
 */

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const ROOT = new URL("..", import.meta.url).pathname;
const TESTS_DIR = join(ROOT, "src-tests");

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", ...opts });
  return { code: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

const testFiles = existsSync(TESTS_DIR)
  ? readdirSync(TESTS_DIR).filter((f) => /\.test\.ts$/.test(f)).sort()
  : [];
if (testFiles.length === 0) {
  console.error("❌ src-tests/ 下没有任何 *.test.ts（后端测试门为空转）");
  process.exit(1);
}

if (!process.argv.includes("--skip-typecheck")) {
  const tsc = run("npx", ["tsc", "-p", "src-tests/tsconfig.json", "--noEmit"]);
  const errors = tsc.stdout.split("\n").filter((l) => l.includes("error TS"));
  if (errors.length > 0) {
    console.error(`❌ src-tests 类型错误 ${errors.length} 个:\n${errors.slice(0, 15).join("\n")}`);
    process.exit(1);
  }
}

const entry = join(TESTS_DIR, ".entry.generated.ts");
const outfile = join(ROOT, ".backend-test-bundle.cjs");
try {
  writeFileSync(entry, testFiles.map((f) => `import "./${f.replace(/\.ts$/, "")}";`).join("\n"));
  esbuild.buildSync({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile,
    logLevel: "silent",
  });
  const result = spawnSync(process.execPath, ["--test", outfile], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 120000,
    maxBuffer: 8 * 1024 * 1024,
  });
  const out = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  if ((result.status ?? 1) !== 0) {
    console.error(`❌ 后端 node --test 退出码 ${result.status}\n${out.slice(-4000)}`);
    process.exit(1);
  }
  const summary = out.split("\n").filter((l) => /^# (tests|pass|fail)/.test(l));
  console.log(summary.join("\n"));
  console.log(`✅ 后端单元测试（${testFiles.length} 个文件）`);
} finally {
  rmSync(entry, { force: true });
  rmSync(outfile, { force: true });
}
