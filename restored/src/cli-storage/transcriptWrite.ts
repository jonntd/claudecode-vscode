/**
 * transcriptWrite.ts —— 内嵌 CLI transcript JSONL 写入 + 首 prompt/内容类型扫描
 * （存储层前半 2/7）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [77554-77556]  c$e  → writeTranscriptFile（恒以 "w" 模式落盘）
 *   - [77557-77574]  $wn  → writeTranscriptLines（mode 384(0600)；drain/finish 背压；
 *                     hoverRest 且 (w 或非空) 时改走后端）
 *   - [77575-77590]  Bwn  → writeTranscriptToBackend（replaceRecords publishDiscipline
 *                     "inPlace" + mode 384，或 append）
 *   - [77591-77614]  Hwn  → extractFirstPromptFromTranscript（逐行前向扫描，QFe 提取）
 *   - [77615-77631]  jwn  → detectFirstContentType（首个 user 行内 image/document 判定）
 *
 * 原始压缩符号 → 新命名对照：
 *   c$e  → writeTranscriptFile
 *   $wn  → writeTranscriptLines
 *   Bwn  → writeTranscriptToBackend
 *   Hwn  → extractFirstPromptFromTranscript
 *   jwn  → detectFirstContentType
 *   rm   → fsSync（node:fs）          C8 → eventsOnce（node:events once）
 *   QFe  → extractUserMessageSummary（../storage/pluginPrompt，@26013-26051 同体）
 *
 * 外部依赖（均已由既有批次还原，直接 import）：
 *   QFe  → extractUserMessageSummary / UserSummaryState（../storage/pluginPrompt）
 *
 * [还原省略] 无。
 */

import { once as eventsOnce } from "events";
import * as fsSync from "fs";
import { extractUserMessageSummary, UserSummaryState } from "../storage/pluginPrompt";
import type { StorageResult, TranscriptStorageBackend } from "../storage/transcriptRead";

/** 写入侧 hoverRest 选项最小面（与 transcriptReadFast.ts 的 TranscriptHoverOptions 结构相容）。 */
interface TranscriptWriteRestOptions {
  hoverRestOn: boolean;
  source: { backend: TranscriptStorageBackend; key?: unknown; [field: string]: unknown };
  [field: string]: unknown;
}

/** 后端记录载荷：每条 transcript 行一个 { data }（data 含行尾换行）。 */
interface TranscriptRecordPayload {
  data: string;
}

/**
 * TranscriptWriteBackend：在 TranscriptStorageBackend（带字符串索引签名）上声明
 * 写入侧成员；CLI 后端实际携带 replaceRecords/append。
 */
interface TranscriptWriteBackend extends TranscriptStorageBackend {
  replaceRecords(
    key: unknown,
    records: TranscriptRecordPayload[],
    options: { publishDiscipline: string; mode: number },
  ): Promise<StorageResult>;
  append(key: unknown, records: TranscriptRecordPayload[]): Promise<StorageResult>;
}

/**
 * c$e（@77554-77556）→ writeTranscriptFile：以覆盖（"w"）模式写入 JSONL transcript。
 */
export async function writeTranscriptFile(
  filePath: string,
  entries: unknown[],
  hover?: TranscriptWriteRestOptions,
): Promise<void> {
  return writeTranscriptLines(filePath, entries, "w", hover);
}

/**
 * $wn（@77557-77574）→ writeTranscriptLines：文件流写入（mode 384 = 0o600），逐行
 * JSON.stringify + "\n"；写满缓冲则等待 "drain"；收尾 end + "finish"。
 * hoverRest 激活且（覆盖模式或有内容）时改走后端 writeTranscriptToBackend。
 */
export async function writeTranscriptLines(
  filePath: string,
  entries: unknown[],
  flags: "w" | "a",
  hover?: TranscriptWriteRestOptions,
): Promise<void> {
  if (hover !== undefined && hover.hoverRestOn && (flags === "w" || entries.length > 0))
    return writeTranscriptToBackend(hover.source, entries, flags);
  const stream = fsSync.createWriteStream(filePath, { mode: 384, flags });
  try {
    for (const entry of entries)
      if (
        !stream.write(
          JSON.stringify(entry) +
            `
`,
        )
      )
        await eventsOnce(stream, "drain");
    stream.end();
    await eventsOnce(stream, "finish");
  } catch (error) {
    stream.destroy();
    throw error;
  }
}

/**
 * Bwn（@77575-77590）→ writeTranscriptToBackend：后端写入。
 * "w" → replaceRecords(key, records, { publishDiscipline: "inPlace", mode: 384 })；
 * 其他 → append(key, records)。失败抛 Error（逐字消息 + cause）。
 */
export async function writeTranscriptToBackend(
  source: { backend: TranscriptStorageBackend; key?: unknown },
  entries: unknown[],
  flags: "w" | "a",
): Promise<void> {
  const { backend, key } = source;
  const writeBackend = backend as TranscriptWriteBackend;
  const records = entries.map(
    (entry) => ({
      data:
        JSON.stringify(entry) +
        `
`,
    }),
  );
  if (flags === "w") {
    const replaced = await writeBackend.replaceRecords(key, records, { publishDiscipline: "inPlace", mode: 384 });
    if (!replaced.ok) throw Error("transcript stream replace failed", { cause: replaced.error });
    return;
  }
  const appended = await writeBackend.append(key, records);
  if (!appended.ok) throw Error("transcript stream append failed", { cause: appended.error });
}

/**
 * Hwn（@77591-77614）→ extractFirstPromptFromTranscript：整段 transcript 文本逐行
 * 前向扫描；仅考察 user 行（跳过 tool_result / isMeta / isCompactSummary 行），
 * QFe（→ extractUserMessageSummary）命中即返回；扫完未命中返回 commandFallback
 * （<command-name> 的首见值）。
 */
export function extractFirstPromptFromTranscript(transcriptText: string, mode: "stored" | "shown" = "stored"): string {
  let offset = 0;
  const state: UserSummaryState = { commandFallback: "" };
  while (offset < transcriptText.length) {
    const nl = transcriptText.indexOf(
      `
`,
      offset,
    );
    const line = nl >= 0 ? transcriptText.slice(offset, nl) : transcriptText.slice(offset);
    offset = nl >= 0 ? nl + 1 : transcriptText.length;
    if (!line.includes(`"type":"user"`) && !line.includes(`"type": "user"`)) continue;
    if (line.includes(`"tool_result"`)) continue;
    if (line.includes(`"isMeta":true`) || line.includes(`"isMeta": true`)) continue;
    if (line.includes(`"isCompactSummary":true`) || line.includes(`"isCompactSummary": true`)) continue;
    try {
      const entry = JSON.parse(line);
      const prompt = extractUserMessageSummary(entry, state, mode);
      if (prompt !== undefined) return prompt;
    } catch {
      continue;
    }
  }
  return state.commandFallback;
}

/**
 * jwn（@77615-77631）→ detectFirstContentType：首个合格 user 行内含
 * image / document 块时返回 "Image" / "Document"，否则 ""。
 */
export function detectFirstContentType(transcriptText: string): string {
  let offset = 0;
  while (offset < transcriptText.length) {
    const nl = transcriptText.indexOf(
      `
`,
      offset,
    );
    const line = nl >= 0 ? transcriptText.slice(offset, nl) : transcriptText.slice(offset);
    offset = nl >= 0 ? nl + 1 : transcriptText.length;
    if (!line.includes(`"type":"user"`) && !line.includes(`"type": "user"`)) continue;
    if (line.includes(`"tool_result"`)) continue;
    if (line.includes(`"isMeta":true`) || line.includes(`"isMeta": true`)) continue;
    if (line.includes(`"type":"image"`) || line.includes(`"type": "image"`)) return "Image";
    if (line.includes(`"type":"document"`) || line.includes(`"type": "document"`)) return "Document";
  }
  return "";
}

// [还原省略] 原文中 writeTranscriptLines（$wn）/ writeTranscriptToBackend（Bwn）为模块
// 底部自由函数，由 c$e/Hwn 所在模块单向引用；此处按私有辅助导出以便后半区消费。
