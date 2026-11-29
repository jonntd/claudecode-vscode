/**
 * refusalBanner.test —— DPe（safeguard 暂停正文）逐字还原钉住。
 * 原版：@3436995 DPe = EPe + 可选 CPe.paused；kPe 首见文案仅对
 * 非 fable + 带 safeguard（opus5.5/sonnet）的模型且类别在 hPe 表内。
 */
import assert from "node:assert/strict";
import { test } from "node:test";

// esbuild cjs 不支持 top-level await —— 在用例内动态 import
let DPe: (model: string, category: string | null, origModel: string, fallback: string) => string;
const KD = "The previous model";
const load = async (): Promise<void> => {
  if (DPe === undefined) ({ DPe } = (await import("../components/PermissionBanners")) as typeof import("../components/PermissionBanners"));
};

test("DPe：通用文（无类别、无 safeguard 家族）", async () => {
  await load();
  const out = DPe("Opus 4.6", null, "claude-opus-4-6", "Sonnet 4.5");
  assert.equal(out, "Opus 4.6's safeguards flagged this message. This sometimes happens with safe, normal conversations.");
});

test("DPe：bio/cyber 专文（无首见文案时）", async () => {
  await load();
  const out = DPe("Opus 4.6", "bio", "claude-opus-4-6", KD);
  assert.equal(
    out,
    "Opus 4.6's safeguards flagged this message. Our intentionally broad safeguards allow us to deliver more capabilities faster, but can sometimes flag legitimate biology tasks.",
  );
});

test("DPe：sonnet + cyber → 首见文案（firstTimeOn 后缀）+ paused 提示", async () => {
  await load();
  const out = DPe("Sonnet 4.5", "cyber", "claude-sonnet-4-5", "Opus 4.6");
  assert.ok(out.startsWith("Sonnet 4.5's safeguards flagged this session. "), out);
  assert.ok(out.includes("You may be seeing this for the first time on a Sonnet model:"), out);
  assert.ok(out.endsWith(" Edit and retry, or continue with Opus 4.6."), out);
});

test("DPe：sonnet + frontier_llm → 通用正文 + recoveryAfterGeneralLead 触发 paused", async () => {
  await load();
  // 原版 kPe 的 categories 门槛只放行 sonnet 自己的 cyber；frontier_llm 落回通用文，
  // 但 SPe 的 recoveryAfterGeneralLead=["frontier_llm"] 仍追加 paused 提示
  const out = DPe("Sonnet 4.5", "frontier_llm", "claude-sonnet-4-5", "Opus 4.6");
  assert.equal(
    out,
    "Sonnet 4.5's safeguards flagged this message. This sometimes happens with safe, normal conversations. Edit and retry, or continue with Opus 4.6.",
  );
});

test("DPe：fallback 为 KD 或与原名相同 → 无 paused 提示", async () => {
  await load();
  const out = DPe("Sonnet 4.5", "cyber", "claude-sonnet-4-5", KD);
  assert.ok(!out.includes("Edit and retry"), out);
  const out2 = DPe("Sonnet 4.5", "cyber", "claude-sonnet-4-5", "Sonnet 4.5");
  assert.ok(!out2.includes("Edit and retry"), out2);
});

test("DPe：fable 原模型 → 无首见文案（bue 排除），落回 cyber 专文", async () => {
  await load();
  // 原版：fable 非 safeguard 家族（zWt=false）→ kPe 不命中；
  // MWt("cyber") 命中 → FWt 专文（非通用文）
  const out = DPe("Fable", "cyber", "claude-fable-2", "Opus 4.6");
  assert.equal(
    out,
    "Fable's safeguards flagged this message. Our intentionally broad safeguards allow us to deliver more capabilities faster, but can sometimes flag legitimate coding and cybersecurity tasks.",
  );
});
