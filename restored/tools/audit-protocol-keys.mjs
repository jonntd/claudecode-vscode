#!/usr/bin/env node
/**
 * audit-protocol-keys —— 对拍 webview↔宿主协议载荷键名（字段名漂移检测）。
 *
 * 背景（2026-11-15）：show_notification 曾发 `kind` 而宿主 channel.ts 解构
 * `severity` → severity 恒 undefined 落 default 分支、buttons/onlyIfNotVisible
 * 全丢。此类「webview 发 A 键、宿主读 B 键」的漂移在 esbuild 扁平产物 + store 面
 * `as never` 下编译期全盲，只能靠对拍捕捉。本脚本把两条证据源逐类型对齐：
 *
 *   证据A：webview-src/connection.ts 的 `sendRequest({ type:"X", ...键 })` 载荷
 *   证据B：宿主 dispatch switch（src/bridge/cliBridgeManager.ts，case "X"）内
 *          对 `request.<键>` 的读取
 *
 * 对每个在 A 中出现且能在 B 中定位到 case 的类型：A 的键集 ∪ B 读取的键集，
 * 键在 A 有但 B 未读 = 潜在漂移（B 可能真不需要）；键在 B 读但 A 未发 = 宿主
 * 读不到（可能落到 default/undefined，同属漂移类）。
 *
 * 用法：node tools/audit-protocol-keys.mjs [--json]
 * 退出码：0 = 无可疑漂移；1 = 存在 flagged 项（人工复核）。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(new URL("..", import.meta.url).pathname);
const connection = readFileSync(join(ROOT, "webview-src/connection.ts"), "utf8");
const host = readFileSync(join(ROOT, "src/bridge/cliBridgeManager.ts"), "utf8");
const channel = readFileSync(join(ROOT, "src/controller/channel.ts"), "utf8");
const hostAll = host + "\n" + channel;

/** 从 startIndex（载荷 `{` 下标）起做花括号配平（字符串感知），返回配平 `}` 下标 */
function extractPayloadObject(source, startIndex) {
  let depth = 0;
  let inStr = null;
  let esc = false;
  for (let i = startIndex; i < source.length; i++) {
    const ch = source[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inStr = ch;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// ---- 证据A：从 connection.ts 提取 { type, keys } ----
// 载荷对象字面量按花括号配平截取（2026-11-18 修正）。
// 旧实现 `sendRequest\(\{type:"X"([\s\S]*?)\}\)\.?` 懒匹配到下游第一个 `})`：
// 对 `sendRequest({…}, channelId)` 这类第二参调用（原版 @179955/@179959 即此
// 形态），载荷对象 `}` 后面是 `,` 而非 `)`，窗口一路吞掉后续方法的形参/类型
// 标注——get_output_style_locations 曾把 createOutputStyle 的
// draft/level/replace/result/channelId 等误计为自己的载荷键（宿主对该类型零
// 读取）→ 假阳性。修正：从 sendRequest( 后的 `{` 起做花括号配平（字符串感知），
// 载荷即对象本体；`(` 与 `{` 间允许空白（多行调用一并纳入对拍覆盖）。
const keySetA = new Map(); // type -> Set(keys)
const sendRe = /sendRequest\(\s*\{/g;
let mm;
while ((mm = sendRe.exec(connection)) !== null) {
  const objStart = mm.index + mm[0].length - 1; // 载荷 `{` 的下标
  const objEnd = extractPayloadObject(connection, objStart);
  if (objEnd === -1) continue;
  // 补上被排除的对象闭括号，让末位键有 delimiter（沿用旧实现的补偿）
  const body = connection.slice(objStart + 1, objEnd) + "}";
  const typeMatch = body.match(/^\s*type:\s*"([A-Za-z0-9_]+)"/);
  if (!typeMatch) continue;
  const type = typeMatch[1];
  // 键名：标识符 tokens（排除 type/ 已知非数据键）
  const keys = new Set(
    [...body.matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\s*[,}:)\]]/g)].map((x) => x[1]),
  );
  keys.delete("type");
  keySetA.set(type, keys);
}

// ---- 证据B：宿主读取键 ----
// 在 case "X"（switch，cliBridgeManager）或 `request.type === "X"` /
// `envelope.type === "X"`（if 链，channel.ts）块内收集 `request.<键>` 与
// 解构 `{ a, b } = request` 的读取。
const keySetB = new Map(); // type -> Set(keys)

function collectKeys(block) {
  const keys = new Set();
  for (const dot of block.matchAll(/\brequest\s*\.\s*([A-Za-z_$][A-Za-z0-9_$]*)/g)) keys.add(dot[1]);
  for (const dot of block.matchAll(/\benvelope\s*\.\s*([A-Za-z_$][A-Za-z0-9_$]*)/g)) keys.add(dot[1]);
  for (const destr of block.matchAll(/\{\s*([A-Za-z_$][A-Za-z0-9_$,:\s?]*?)\s*\}\s*=\s*request/g)) {
    for (const k of destr[1].matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g)) keys.add(k[1]);
  }
  for (const destr of block.matchAll(/\{\s*([A-Za-z_$][A-Za-z0-9_$,:\s?]*?)\s*\}\s*=\s*envelope/g)) {
    for (const k of destr[1].matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g)) keys.add(k[1]);
  }
  return keys;
}

// switch：case "X": [{] ... 到下一个 case/default
const caseRe = /case\s+"([A-Za-z0-9_]+)"\s*:\s*\{?([\s\S]*?)(?=\n\s*case\s+"|\n\s*default\s*:|\n\s*\}\s*;)/g;
let cm;
while ((cm = caseRe.exec(hostAll)) !== null) {
  const type = cm[1];
  if (!keySetB.has(type)) keySetB.set(type, new Set());
  for (const k of collectKeys(cm[2])) keySetB.get(type).add(k);
}

// if 链：`request.type === "X"` / `envelope.type === "X"` 到下一个 type 判定或 }
const ifRe = /(?:request|envelope)\s*\.\s*type\s*===\s*"([A-Za-z0-9_]+)"\s*[\s\S]*?{([\s\S]*?)(?=\n\s*(?:if|else if|return|case)|}\s*\n\s*(?:if|else|return|case))/g;
let im;
while ((im = ifRe.exec(hostAll)) !== null) {
  const type = im[1];
  if (!keySetB.has(type)) keySetB.set(type, new Set());
  for (const k of collectKeys(im[2])) keySetB.get(type).add(k);
}

// ---- 对拍 ----
const flags = [];
const AUDIT_OK_PREFIXES = ["type", "requestId", "streamId", "target", "async", "rawRequest"];
// 2026-11-15 实证豁免：宿主把整个 request 透传给 mcpConfigManager.addServer/removeServer
// （原版逐字一致：addServer(e.request, e.request.cwd??this.cwd)），字段消费在 manager 内部，
// 对拍器只见 case 块内无 request.<键> 读取 → 误报。channel.ts if 链五类型
// （new_conversation_tab/open_in_editor/show_notification/rename_tab/get_current_selection）
// 真身在 channel.ts 且与原版逐字对齐（HANDOFF §5）——ifRe 正则对 else-if 长链提取不稳 → 误报。
const AUDIT_OK_TYPES = new Set([
  "add_mcp_server", "remove_mcp_server",
  "new_conversation_tab", "open_in_editor", "show_notification",
  "rewind_code", // caseRe 对嵌套 withChannel(async ...{...}) 的 `});` 提前截断块 → 解构读取丢失；实证两侧均为 {userMessageId, dryRun}（原版逐字一致）
  // 2026-11-21 实证豁免（audit2-proto 引导序列批次）：channel.ts else-if 长链
  // （set_session_unread @1501 / unarchive_sessions @1520）ifRe 对 else-if 提取不稳
  // → 宿主侧只收到 "request"、漏 sessionKey/unread/sessionIds。webview 侧载荷与原版
  // 逐字一致（setSessionUnread {sessionKey,unread} 原体 @179843；unarchiveSessions
  // {sessionIds} 原体 @179800），宿主真实读取 channel.ts:1502 sessionKey/unread、
  // :1521-1522 + cliBridgeManager.ts:5048 sessionIds——同族误报豁免。
  "set_session_unread", "unarchive_sessions",
]);

for (const [type, aKeys] of keySetA) {
  if (AUDIT_OK_TYPES.has(type)) continue;
  const bKeys = keySetB.get(type);
  if (!bKeys) {
    flags.push({ type, level: "info", msg: "webview 发请求但宿主 switch 无对应 case（可能走 channel.ts if 链）" });
    continue;
  }
  const aExtra = [...aKeys].filter((k) => !bKeys.has(k) && !AUDIT_OK_PREFIXES.includes(k));
  const bExtra = [...bKeys].filter((k) => !aKeys.has(k) && !AUDIT_OK_PREFIXES.includes(k));
  if (aExtra.length || bExtra.length) {
    flags.push({ type, level: "flag", a: aExtra, b: bExtra });
  }
}

const wantJson = process.argv.includes("--json");
if (wantJson) {
  console.log(JSON.stringify(flags, null, 2));
} else {
  for (const f of flags) {
    if (f.level === "info") console.log(`[info] ${f.type}: ${f.msg}`);
    else {
      console.log(`[FLAG] ${f.type}: webview键[${f.a.join(",")}] 宿主未读 | 宿主读[${f.b.join(",")}] webview未发`);
    }
  }
  const real = flags.filter((f) => f.level === "flag");
  console.log(`\n对拍 ${keySetA.size} 个载荷；flagged ${real.length}、info ${flags.length - real.length}`);
}
process.exit(flags.some((f) => f.level === "flag") ? 1 : 0);