#!/usr/bin/env node
// 有意添加(非原版):上下文上限快速探针。
//
// 设计前提:CLI 未配置 contextWindow 时按 200000 压缩,所以真正要回答的不是「精确多少」,
// 而是「这个模型够不够 20 万」。够 → 不用配;不够 → 才需要量出真实值。
// 因此顺序是「零成本手段优先 → 单发 200k 判定 → 不够再二分」,而不是无脑阶梯加压。
//
// 四层手段(逐层降级):
//   1. 元数据:GET /v1/models 找 context_length / context_window(0 次生成,最快)
//   2. max_tokens 溢出:2 token 输入 + 巨大 max_tokens,让服务端报「input+max_tokens > 上限」
//   3. 200k 单发判定:过 = 无需配置;超限 = 进入第 4 层
//   4. 二分:128k → 64k → 32k,定位真实值
//
// 用法:
//   node scripts/probe-context-window.mjs --fast                  # 当前激活模型
//   node scripts/probe-context-window.mjs --fast --model cnb-hy3
//   node scripts/probe-context-window.mjs --all                   # 全量模型跑第 3 层
//   node scripts/probe-context-window.mjs --steps 64k,128k,256k   # 旧阶梯模式
//
// 只读 provider_config.json,只发 /v1/messages 与 /v1/models,不改任何配置。探测计费。

import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(`--${f}`);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : fallback;
};

const configPath = arg("config", path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "provider_config.json"));
const cfg = JSON.parse(await readFile(configPath, "utf8")).config ?? {};
const provider = cfg.providerConfigRules.providerRules.find((p) => p.config?.api) ?? cfg.providerConfigRules.providerRules[0];
const base = provider.config.api.baseUrl.replace(/\/+$/, "");
const key = provider.config.access.apiKey;
// 协议适配:anthropic-messages 打 /v1/messages;openai-* 打 /v1/chat/completions。
// 两者只影响传输层,窗口/压缩判定在 CLI 侧同一段代码,结果应完全一致——本脚本用来验证这一点。
const apiType = arg("protocol", provider.config.api.type);
const isOpenAI = apiType !== "anthropic-messages";
const endpoint = isOpenAI ? `${base}/v1/chat/completions` : `${base}/v1/messages`;
const H = isOpenAI
  ? {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
      "user-agent": "claude-cli/2.1.317 (external, cli)",
      accept: "application/json",
    }
  : {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "user-agent": "claude-cli/2.1.317 (external, cli)",
      accept: "application/json",
    };

// 英文填充:约 6.05 字符/token;词表常见,避免上游做特殊压缩。
const PARA =
  "The quick brown fox jumps over the lazy dog while the engineer reviews the deployment pipeline " +
  "and documents the migration steps for the distributed storage layer. ";
const CPT = 6.05;
const fill = (chars) => (PARA.repeat(Math.ceil(chars / PARA.length) + 1)).slice(0, chars);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 单次调用;503/429 按退避重试(该网关有 egress 风控,大 body 易触发)。 */
async function call(model, content, maxTokens, retries = 3) {
  const body = JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: "user", content }] });
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const t0 = Date.now();
    try {
      const res = await fetch(endpoint, { method: "POST", headers: H, body });
      const text = await res.text();
      const ms = Date.now() - t0;
      if (res.status === 503 || res.status === 429) {
        if (attempt < retries) {
          const wait = 3000 * (attempt + 1);
          console.log(`      · HTTP ${res.status}(限速),${wait / 1000}s 后重试…`);
          await sleep(wait);
          continue;
        }
        return { kind: "throttled", status: res.status, ms, raw: text.slice(0, 200) };
      }
      if (!res.ok) return { kind: "error", status: res.status, ms, raw: text.slice(0, 400) };
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        return { kind: "error", status: res.status, ms, raw: "非 JSON 响应" };
      }
      return {
        kind: "ok",
        status: res.status,
        ms,
        inputTokens: isOpenAI ? (json.usage?.prompt_tokens ?? 0) : (json.usage?.input_tokens ?? 0),
        // thinking 型模型(hy3/glm 等)正文可能为空、只吐 thinking,两处都要看;
        // OpenAI 协议下 reasoning 在 message.reasoning_content,一并拼进来。
        text: isOpenAI
          ? [json.choices?.[0]?.message?.content ?? "", json.choices?.[0]?.message?.reasoning_content ?? ""].join("")
          : (json.content ?? []).map((b) => b.text ?? b.thinking ?? "").join(""),
      };
    } catch (error) {
      if (attempt < retries) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      return { kind: "error", status: 0, ms: Date.now() - t0, raw: String(error?.message ?? error).slice(0, 200) };
    }
  }
}

/** 从报错文案里抠「上限」数字:maximum context length is 131072 / 200000 tokens 之类。 */
function extractLimit(raw) {
  const text = String(raw);
  const patterns = [
    /(?:maximum|max)[^0-9]{0,40}(\d{4,8})\s*tokens?/i,
    /(\d{4,8})\s*tokens?[^0-9]{0,30}(?:maximum|limit|allowed)/i,
    /context[^0-9]{0,30}(\d{4,8})/i,
    /(\d{4,8})\s*>\s*(\d{4,8})/,
    /(?:上限|最大|超过)[^0-9]{0,20}(\d{4,8})/,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (m) {
      const n = Number(m[m.length - 1] ?? m[1]);
      if (Number.isFinite(n) && n >= 8000 && n <= 2e6) return n;
    }
  }
  return undefined;
}

/** 第 1 层:模型元数据里找窗口字段(不同网关叫法不同)。 */
async function probeMetadata(model) {
  try {
    const res = await fetch(`${base}/v1/models`, { headers: H });
    if (!res.ok) return undefined;
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
    let hit;
    const walk = (node, depth = 0) => {
      if (!node || typeof node !== "object" || depth > 4) return;
      for (const [k, v] of Object.entries(node)) {
        if (/context/i.test(k) && typeof v === "number" && v >= 8000) hit = v;
        else if (v && typeof v === "object") walk(v, depth + 1);
      }
    };
    for (const entry of list) if (entry?.id === model) walk(entry);
    return hit;
  } catch {
    return undefined;
  }
}

/** 第 2 层:input 极小 + max_tokens 极大,让服务端主动报「输入+输出 > 上限」。 */
async function probeMaxTokensSpill(model) {
  const r = await call(model, "hi", 2000000, 0);
  if (r.kind === "ok") return undefined; // 网关不校验 max_tokens,此层无效
  const n = extractLimit(r.raw);
  return n ? { limit: n, raw: r.raw } : undefined;
}

/**
 * 单档探测:头/中/尾三处哨兵 + token 数量校验。
 * 只查首尾不够——实测该网关会做「保头保尾、丢中间」的静默截断,首尾都在但 input_tokens 只有几百。
 * 因此三重判定:三个哨兵都要复述,且服务端报的 input_tokens 不得显著低于目标值。
 */
async function probeAt(model, targetTokens) {
  const tag = () => Math.random().toString(36).slice(2, 7);
  const head = `H${tag()}`;
  const mid = `M${tag()}`;
  const tail = `T${tag()}`;
  const filler = fill(Math.round(targetTokens * CPT));
  const half = Math.floor(filler.length / 2);
  const content =
    `HEAD=${head}\n\n${filler.slice(0, half)}\n\nMID=${mid}\n\n${filler.slice(half)}\n\nTAIL=${tail}\n\n` +
    `Reply with exactly: HEAD=<code> MID=<code> TAIL=<code>`;
  const r = await call(model, content, 512);
  if (r.kind === "ok") {
    const sawHead = r.text.includes(head);
    const sawMid = r.text.includes(mid);
    const sawTail = r.text.includes(tail);
    // 服务端报的输入量低于目标 80% = 上游截断/压缩,不能算「窗口够」
    const tokenOk = r.inputTokens >= Math.round(targetTokens * 0.8);
    return {
      ok: true,
      inputTokens: r.inputTokens,
      complete: sawHead && sawMid && sawTail && tokenOk,
      ms: r.ms,
      note: [
        sawHead ? "" : "头缺失",
        sawMid ? "" : "中缺失",
        sawTail ? "" : "尾缺失",
        tokenOk ? "" : `仅计 ${fmt(r.inputTokens)} token(截断)`,
      ]
        .filter(Boolean)
        .join(" / "),
    };
  }
  return { ok: false, status: r.status, limit: extractLimit(r.raw), raw: r.raw, ms: r.ms };
}

const fmt = (n) => n.toLocaleString("en-US");

async function fastProbe(model) {
  console.log(`\n── ${model}`);

  const meta = await probeMetadata(model);
  if (meta) {
    console.log(`  [1] 元数据      : context_length = ${fmt(meta)}  ← 0 成本,直接用`);
    return { model, window: meta, via: "metadata" };
  }
  console.log(`  [1] 元数据      : 无 context 字段`);

  const spill = await probeMaxTokensSpill(model);
  if (spill) {
    console.log(`  [2] max_tokens  : 报错暴露上限 ${fmt(spill.limit)}`);
    return { model, window: spill.limit, via: "max_tokens_spill" };
  }
  console.log(`  [2] max_tokens  : 网关不校验,无效`);

  // 第 3 层:判 200k —— 够就无需配置(CLI 默认值即 20 万)
  const at200 = await probeAt(model, 200000);
  if (at200.ok && at200.complete) {
    console.log(`  [3] 200k 单发   : ✓ 通过(实测 ${fmt(at200.inputTokens)} tokens,${(at200.ms / 1000).toFixed(1)}s)→ 无需配置`);
    return { model, window: undefined, via: "ok_at_200k", atLeast: 200000 };
  }
  if (at200.ok && !at200.complete) {
    console.log(`  [3] 200k 单发   : ⚠ 返回 200 但内容不完整(${at200.note})→ 上游静默截断,窗口不可信`);
  } else {
    console.log(`  [3] 200k 单发   : ✗ 超限(HTTP ${at200.status}${at200.limit ? `,报错上限 ${fmt(at200.limit)}` : ""})`);
    if (at200.limit) return { model, window: at200.limit, via: "error_message" };
  }

  // 第 4 层:二分 128k → 64k → 32k
  let lo = 0;
  let hi = 200000;
  for (const target of [128000, 64000, 32000]) {
    const r = await probeAt(model, target);
    if (r.ok && r.complete) {
      lo = target;
      console.log(`  [4] ${target / 1000}k 二分  : ✓ 通过(实测 ${fmt(r.inputTokens)})`);
      break;
    }
    hi = target;
    if (r.ok) {
      console.log(`  [4] ${target / 1000}k 二分  : ⚠ 200 但不可信(${r.note})`);
    } else {
      console.log(`  [4] ${target / 1000}k 二分  : ✗ HTTP ${r.status}${r.limit ? `,报错上限 ${fmt(r.limit)}` : ""}${r.raw ? ` :: ${String(r.raw).replace(/\s+/g, " ").slice(0, 120)}` : ""}`);
    }
    if (r.limit) return { model, window: r.limit, via: "error_message" };
  }
  return { model, window: lo || undefined, via: lo ? "bisect" : "failed", lo, hi };
}

// ---- 入口 ----------------------------------------------------------------

console.log(`provider : ${provider.providerName ?? provider.providerId}`);
console.log(`baseUrl  : ${base}`);
console.log(`protocol : ${apiType}  →  ${endpoint}`);
console.log(`config   : ${configPath}`);

const results = [];
if (has("all")) {
  const ids = provider.config.personalModelIds ?? [];
  console.log(`mode     : 全量 ${ids.length} 个模型(逐层判定)`);
  for (const id of ids) results.push(await fastProbe(id));
} else if (has("steps")) {
  const parseSize = (s) => {
    const m = /^(\d+(?:\.\d+)?)([km])?$/i.exec(String(s).trim());
    if (!m) return undefined;
    return Math.round(Number(m[1]) * (m[2]?.toLowerCase() === "m" ? 1e6 : m[2]?.toLowerCase() === "k" ? 1e3 : 1));
  };
  const model = arg("model", cfg.defaultModelSelection.modelId);
  console.log(`model    : ${model}\nmode     : 阶梯`);
  let lastGood = 0;
  for (const target of (arg("steps", "64k,128k,256k") ?? "").split(",").map(parseSize).filter(Boolean)) {
    const r = await probeAt(model, target);
    if (!r.ok || !r.complete) {
      console.log(`  target≈${fmt(target)} → ✗ HTTP ${r.status}${r.limit ? ` 上限 ${fmt(r.limit)}` : ""}`);
      break;
    }
    lastGood = Math.max(lastGood, r.inputTokens);
    console.log(`  target≈${fmt(target)} → ✓ 实测 ${fmt(r.inputTokens)}`);
  }
  results.push({ model, window: lastGood || undefined, via: "steps" });
} else {
  const model = arg("model", cfg.defaultModelSelection.modelId);
  console.log(`model    : ${model}\nmode     : 快速`);
  results.push(await fastProbe(model));
}

console.log("\n── 结论");
for (const r of results) {
  if (r.via === "ok_at_200k") console.log(`  ${r.model.padEnd(28)} ≥200,000  → 保持留空(吃 20 万默认)`);
  else if (r.window) console.log(`  ${r.model.padEnd(28)} ${fmt(r.window).padStart(9)}  → 建议填 ${Math.floor((r.window * 0.95) / 1000) * 1000}`);
  else console.log(`  ${r.model.padEnd(28)} 探测失败  → 手动确认`);
}
console.log("\n注意:聚合网关按前缀路由到不同上游,换模型需分别探测;探测本身计费。");
