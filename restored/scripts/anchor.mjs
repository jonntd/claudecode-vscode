#!/usr/bin/env node
/**
 * anchor —— 读取原版 bundle 锚点（原 AGENTS.md §1「双坐标系」与 §6 的机械化）。
 *
 * 两种锚点坐标，无需代理记忆：
 *   行号锚点 @265866   → pretty 文件（webview/index.pretty.js），按行切片；
 *   字节锚点 @3457052  → 压缩原版（webview/index.original.js），按字节切片。
 * 自动判别：不带 --file/--bytes 时先按行号读 pretty；行号超界即视为字节偏移，
 * 自动切到 index.original.js（并打印判别结果，避免静默换文件）。
 *
 * 用法：
 *   node scripts/anchor.mjs @265866
 *   node scripts/anchor.mjs @3457052 --file webview/index.js
 *   node scripts/anchor.mjs @265866 --list        # 同时打印同行其它锚点
 *   node scripts/anchor.mjs @265866 --context 60  # 前后上下文（默认 40）
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const argv = process.argv.slice(2);
const anchorArg = argv.find((a) => /^@\d+$/.test(a));
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : null;
};
const ctx = parseInt(opt("context") ?? "40", 10) || 40;

if (!anchorArg) {
  console.error("用法: node scripts/anchor.mjs @<锚点> [--file <相对 restored/ 的路径>] [--context N] [--list]");
  process.exit(2);
}
const n = parseInt(anchorArg.slice(1), 10);
const explicitFile = opt("file");

function load(rel) {
  const abs = join(ROOT, rel);
  try {
    return readFileSync(abs, "utf8");
  } catch (e) {
    console.error(`无法读取 ${abs}: ${e.message}`);
    process.exit(1);
  }
}

function sliceBytes(src, rel) {
  const start = Math.max(0, n - ctx);
  const end = Math.min(src.length, n + ctx);
  console.log(`── ${rel} 字节偏移 ${n}（±${ctx} 字符）──`);
  console.log(src.slice(start, end));
}

function sliceLines(src, rel) {
  const lines = src.split("\n");
  const from = Math.max(1, n - Math.floor(ctx / 2));
  const to = Math.min(lines.length, n + ctx);
  console.log(`── ${rel} 行 ${from}-${to}（锚点 @${n}）──`);
  for (let i = from; i <= to; i++) {
    console.log(`${i === n ? "→" : " "} ${i}: ${lines[i - 1]}`);
  }
  if (argv.includes("--list")) {
    const anchors = [...(lines[n - 1] ?? "").matchAll(/@(\d{4,})/g)].map((m) => m[0]);
    if (anchors.length) console.log(`\n同行其它锚点: ${anchors.join(" ")}`);
  }
}

const forceBytes =
  argv.includes("--bytes") || /index\.original\.js|extension\.js|webview\/index\.js$/.test(explicitFile ?? "");

if (explicitFile) {
  const src = load(explicitFile);
  if (forceBytes) sliceBytes(src, explicitFile);
  else sliceLines(src, explicitFile);
} else if (forceBytes) {
  sliceBytes(load("webview/index.original.js"), "webview/index.original.js");
} else {
  const rel = "webview/index.pretty.js";
  const src = load(rel);
  if (n >= 1 && n <= src.split("\n").length) {
    sliceLines(src, rel);
  } else {
    // 行号超界 → 这是字节偏移。原版压缩件可能不在（gitignore），此时明确报错而非静默。
    console.log(`（@${n} 超出 ${rel} 行数，按字节偏移处理 → webview/index.original.js）`);
    sliceBytes(load("webview/index.original.js"), "webview/index.original.js");
  }
}
