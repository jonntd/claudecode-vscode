#!/usr/bin/env node
/**
 * anchor —— 把原 AGENTS.md §1「双坐标系」与 §6 的原版读取知识机械化为工具。
 *
 * 两种锚点坐标：
 *   行号锚点 @265866   → 指 pretty 文件（webview/index.pretty.js 或 bundle.pretty.js），
 *                        用 sed -n 'N p' 读（本脚本直接切片，等价且更快）。
 *   字节锚点 @3457052  → 指压缩原版（webview/index.js 或 out/extension.js），
 *                        原 §6 建议 dd bs=1 skip=N——本脚本直接 Buffer 切片，等价。
 *
 * 用法：
 *   node scripts/anchor.mjs @265866                       # pretty 行号锚点（默认 index.pretty.js）
 *   node scripts/anchor.mjs @3457052 --file webview/index.js   # 压缩文件字节偏移
 *   通用选项：--context 60（锚点前后行/字符数，默认 40）
 *             --list（对拍同族符号时，额外打印锚点所在行中所有 @NNN 锚点）
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const argv = process.argv.slice(2);
const anchorArg = argv.find((a) => /^@\d+$/.test(a));
const fileArgIdx = argv.indexOf("--file");
const fileArg = fileArgIdx >= 0 ? argv[fileArgIdx + 1] : null;
const ctxIdx = argv.indexOf("--context");
const ctx = ctxIdx >= 0 ? parseInt(argv[ctxIdx + 1], 10) || 40 : 40;

if (!anchorArg) {
  console.error("用法: node scripts/anchor.mjs @<锚点> [--file <相对 restored/ 的文件>] [--context N]");
  process.exit(2);
}
const n = parseInt(anchorArg.slice(1), 10);

const isByteAnchor = argv.includes("--bytes") || /index\.original\.js|extension\.js|webview\/index\.js$/.test(fileArg ?? "");
const defaultFile = isByteAnchor ? "webview/index.original.js" : "webview/index.pretty.js";
const file = join(ROOT, fileArg ?? defaultFile);

let src;
try {
  src = readFileSync(file, "utf8");
} catch (e) {
  console.error(`无法读取 ${file}: ${e.message}`);
  process.exit(1);
}

if (isByteAnchor) {
  const start = Math.max(0, n - ctx);
  const end = Math.min(src.length, n + ctx);
  console.log(`── ${file} 字节偏移 ${n}（±${ctx} 字符）──`);
  console.log(src.slice(start, end));
} else {
  const lines = src.split("\n");
  if (n < 1 || n > lines.length) {
    console.error(`行号 ${n} 超界（文件共 ${lines.length} 行）。若是字节偏移请加 --bytes。`);
    process.exit(1);
  }
  const from = Math.max(1, n - Math.floor(ctx / 2));
  const to = Math.min(lines.length, n + ctx);
  console.log(`── ${file} 行 ${from}-${to}（锚点 @${n}）──`);
  for (let i = from; i <= to; i++) {
    const mark = i === n ? "→" : " ";
    console.log(`${mark} ${i}: ${lines[i - 1]}`);
  }
  if (argv.includes("--list")) {
    const line = lines[n - 1] ?? "";
    const anchors = [...line.matchAll(/@(\d{4,})/g)].map((m) => m[0]);
    if (anchors.length) console.log(`\n同行其它锚点: ${anchors.join(" ")}`);
  }
}
