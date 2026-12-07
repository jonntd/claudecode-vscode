#!/usr/bin/env node
/**
 * log-path —— 把原 AGENTS.md §6「真机诊断」的散文路径机械化为命令。
 *
 * 原文要求代理记住一串带 <session>/window* 通配的 macOS 路径、再手动 grep。
 * 通配符每次会话都不同，散文路径抄错即白跑一轮；这里直接解析出最新日志文件。
 *
 * 用法：
 *   node scripts/log-path.mjs                 # 打印最新日志绝对路径（无日志则非零退出）
 *   node scripts/log-path.mjs --errors        # 附带错误行（[error] / webview_uncaught）
 *   node scripts/log-path.mjs --all           # 列出全部会话日志（新→旧）
 *   node scripts/log-path.mjs --file <路径>   # 指定文件时只做错误提取
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import os from "node:os";

const argv = process.argv.slice(2);
const flag = (f) => argv.includes(`--${f}`);
const fileIdx = argv.indexOf("--file");
const explicit = fileIdx >= 0 ? argv[fileIdx + 1] : null;

const LOG_ROOT = join(os.homedir(), "Library/Application Support/Antigravity IDE/logs");
/** 扩展日志目录名随发布身份变化（claude-restored.* 旧身份 / gode* 现身份），
 *  按目录名+文件名匹配而不是写死一个——写死的那条路径已经在 2026-12 失效。 */
const EXT_DIR_RE = /(claude-restored|gode)/i;
const LOG_FILE_RE = /(Claude VSCode|Gode Code|gode-host)\.log$/i;

/** 已知无害噪声：出现不代表故障（原 §6 清单，判定逻辑在此，不写在文档里）。 */
const HARMLESS = [
  "Channel not found for logEvent",
  "No handler for response with requestId",
  "Failed to connect to remote server",
];

function discover() {
  if (!existsSync(LOG_ROOT)) return [];
  const found = [];
  for (const session of readdirSync(LOG_ROOT, { withFileTypes: true })) {
    if (!session.isDirectory()) continue;
    const sessionDir = join(LOG_ROOT, session.name);
    for (const win of readdirSync(sessionDir, { withFileTypes: true })) {
      if (!win.isDirectory() || !win.name.startsWith("window")) continue;
      const exthost = join(sessionDir, win.name, "exthost");
      if (!existsSync(exthost)) continue;
      for (const ext of readdirSync(exthost, { withFileTypes: true })) {
        if (!ext.isDirectory() || !EXT_DIR_RE.test(ext.name)) continue;
        const extDir = join(exthost, ext.name);
        for (const f of readdirSync(extDir)) {
          if (!LOG_FILE_RE.test(f)) continue;
          const p = join(extDir, f);
          found.push({ path: p, mtime: statSync(p).mtimeMs });
        }
      }
    }
  }
  return found.sort((a, b) => b.mtime - a.mtime);
}

const target = explicit ?? discover()[0]?.path;
if (!target) {
  console.error(`未找到真机日志。已搜索: ${LOG_ROOT}/<session>/window*/exthost/(claude-restored|gode)*/*.log`);
  console.error("提示：IDE 未启动过、或扩展安装目录名不是 claude-restored.claude-code-restored。");
  process.exit(1);
}

if (flag("all")) {
  for (const f of discover()) console.log(f.path);
  process.exit(0);
}

console.log(target);

if (flag("errors")) {
  const lines = readFileSync(target, "utf8").split("\n");
  const hits = lines.filter((l) => /\[error\]|webview_uncaught/.test(l));
  const harmful = hits.filter((l) => !HARMLESS.some((n) => l.includes(n)));
  console.log(`\n错误行 ${hits.length} 条，其中已知无害 ${hits.length - harmful.length} 条。`);
  for (const l of harmful.slice(-40)) console.log(`  ${l}`);
  if (harmful.length === 0 && hits.length > 0) {
    console.log("  （全部命中已知无害噪声：Channel not found / No handler for response / Failed to connect to remote server）");
  }
}
