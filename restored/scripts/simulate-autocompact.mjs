#!/usr/bin/env node
// 有意添加(非原版):自动压缩判定本地模拟器。
// 不调用任何真实 API,只把 CLI 2.1.317 二进制里的窗口解析/阈值判定逻辑按原样转写成本地纯函数,
// 用来回答「某个配置下,某个 token 数会不会触发压缩」。
//
// 转写来源(二进制符号,偏移为 claude 可执行文件内位置):
//   Jb   @264140936  resolveAutoCompactWindow(env > settings > clientdata > experiment > model-default > unknown-model > auto)
//   fZt  @264139xxx  env 值夹取:低于 uP 抬到 uP,高于 FL 压到 FL,不可解析则忽略
//   Mzo  @264141xxx  模型默认源;unknown-model 分支要求 !CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT
//   Vhr  @265043xxx  压缩前置守卫:qN() && !sbe() → 直接 return false(不压缩)
//   R5e  @264137xxx  level 判定:blocked(>=s-3000) / compact(>=Ree-13000) / warn(>=Ree-33000) / ok
//   常量 @256457100: xct=200000(默认窗口) mV=200000 uP=1e5 FL=1e6 pVr=20000
//
// 用法:node scripts/simulate-autocompact.mjs

const XTC = 200000; // 未知模型默认窗口
const UP = 100000; // env 值下限(低于即抬到 100000)
const FL = 1000000; // env 值上限
const PVr = 20000; // 输出预留上限
const THRESHOLD_GAP = 13000; // 压缩点 = Ree - 13000
const WARN_GAP = 20000; // 警告点 = 压缩点 - 20000
const BLOCK_GAP = 3000; // 阻塞点 = fVr - 3000

/** env 值解析(对应 Gwe/fZt):返回 {value} 或 {clamped} */
function parseEnvWindow(raw) {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  if (n < UP) return UP; // below_minimum → 抬到 100000
  if (n > FL) return FL;
  return Math.round(n);
}

/**
 * 对应 Jb():返回 {window, source}
 * 只模拟本仓库会遇到的三种源:env(显式窗口)/ unknown-model(未配置但强制开启)/ auto(未配置且开关关闭)
 */
function resolveWindow({ contextWindow, envAutoCompactWindow, disableUnknownEnforcement }) {
  const modelWindow = contextWindow ?? XTC; // nA():未知模型回落到 xct=200000
  const fromEnv = parseEnvWindow(envAutoCompactWindow);
  if (fromEnv !== undefined) return { window: Math.min(modelWindow, fromEnv), source: "env" };
  if (disableUnknownEnforcement) return { window: modelWindow, source: "auto" }; // Mzo 末支
  return { window: modelWindow, source: "unknown-model" };
}

/** 对应 Ree():压缩判定的有效窗口 = 窗口 - min(maxOutputTokens, 20000) */
const effectiveWindow = (window, maxOutputTokens = 32000) => window - Math.min(maxOutputTokens, PVr);

/** 对应 fVr():阻塞判定用模型真实窗口,不受 autoCompactWindow 影响 */
const blockingBase = (modelWindow, maxOutputTokens = 32000) => modelWindow - Math.min(maxOutputTokens, PVr);

/** 对应 R5e():给定已用 token,返回 level */
function level(used, window, modelWindow, { enabled = true, maxOutputTokens = 32000 } = {}) {
  const ree = effectiveWindow(window, maxOutputTokens);
  const compactAt = ree - THRESHOLD_GAP;
  const warnAt = compactAt - WARN_GAP;
  const blockAt = blockingBase(modelWindow, maxOutputTokens) - BLOCK_GAP;
  if (used >= blockAt) return { level: "blocked", compactAt, warnAt, blockAt };
  if (enabled && used >= compactAt) return { level: "compact", compactAt, warnAt, blockAt };
  if (used >= warnAt) return { level: "warn", compactAt, warnAt, blockAt };
  return { level: "ok", compactAt, warnAt, blockAt };
}

/** 对应 Vhr() 的前置守卫:源为 auto 时本地会话直接跳过压缩 */
const wouldCompact = (source) => source !== "auto";

const fmt = (n) => n.toLocaleString("en-US");

const scenarios = [
  {
    name: "修复前:未配置 + DISABLE=1",
    args: { contextWindow: undefined, envAutoCompactWindow: undefined, disableUnknownEnforcement: true },
    expected: "不压缩(源 auto 被守卫跳过)",
  },
  {
    name: "修复后:未配置(默认 200k)",
    args: { contextWindow: undefined, envAutoCompactWindow: undefined, disableUnknownEnforcement: false },
    expected: "按 200k 压缩",
  },
  {
    name: "已配置 200000",
    args: { contextWindow: 200000, envAutoCompactWindow: 168000, disableUnknownEnforcement: true },
    expected: "按 200k 压缩",
  },
  {
    name: "已配置 160000",
    args: { contextWindow: 160000, envAutoCompactWindow: 128000, disableUnknownEnforcement: true },
    expected: "按 160k 压缩",
  },
];

const probes = [100000, 130000, 140000, 160000, 167000, 175000, 190000];

console.log("自动压缩判定 · 本地模拟(不调用真实 API)\n");

for (const s of scenarios) {
  const { window, source } = resolveWindow(s.args);
  const modelWindow = s.args.contextWindow ?? XTC;
  const ok = wouldCompact(source);
  const base = level(0, window, modelWindow);
  console.log(`── ${s.name}`);
  console.log(`   窗口=${fmt(window)}  源=${source}  守卫=${ok ? "放行" : "跳过(不压缩)"}  预期=${s.expected}`);
  if (!ok) {
    console.log(`   压缩点=—  警告点=—  阻塞点=${fmt(base.blockAt)}`);
    console.log(`   判定:任何 token 数都不会触发压缩,只能等网关报错\n`);
    continue;
  }
  console.log(`   压缩点=${fmt(base.compactAt)}  警告点=${fmt(base.warnAt)}  阻塞点=${fmt(base.blockAt)}`);
  const row = probes
    .map((used) => `${fmt(used)}:${level(used, window, modelWindow).level}`)
    .join("  ");
  console.log(`   逐档:${row}\n`);
}

// 结论:只看「未配置」这一档
const after = resolveWindow(scenarios[1].args);
const at200k = level(200000, after.window, XTC);
console.log("── 结论");
console.log(`  未配置时窗口=${fmt(after.window)} 源=${after.source} → ${wouldCompact(after.source) ? "会压缩" : "不压缩"}`);
console.log(`  压缩点 ${fmt(at200k.compactAt)}:超过即触发自动压缩;${fmt(at200k.blockAt)} 起硬阻塞。`);
console.log(`  注:压缩点是「有效窗口 − 13000」,有效窗口 = 窗口 − min(maxOutputTokens, 20000)。`);
