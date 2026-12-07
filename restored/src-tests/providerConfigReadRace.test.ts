/**
 * 后端单元测试 —— 配置仓读路径的规范化回写不得盖掉并发 update。
 *
 * 背景(2026-12-06 审计):#readCurrent 在文件非规范形态时会 #write 整份回写,而该写
 *   绕开了 updateModuleChain 串行链。交错:read 读到非规范 v1 → 并发 update 在链上写入
 *   v2 → read 的比较仍不成立 → 把 v1 的规范形态整份写回 → **v2 丢失**。
 *   本模块明确靠 1s 轮询观察外部编辑,这个交错真实可达。
 *
 * 语义:①已规范的文件 read 不重写;②非规范的回写成规范形态;
 *      ③回写与 update 并发时,update 的写入必须留在盘上。
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { NodePersonalProviderConfigRepository } from "../src/modelProviders/repository";
import { encodeProviderConfigFile } from "../src/modelProviders/codec";
import { ProviderConfigMap } from "../src/modelProviders/config/provider-config";
import { ModelConfigRules } from "../src/modelProviders/config/model-config";

function withRepo(run: (repo: NodePersonalProviderConfigRepository, file: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "provider-config-"));
  const file = join(dir, "provider_config.json");
  const repo = new NodePersonalProviderConfigRepository({ filePath: file, pollingIntervalMs: false });
  return run(repo, file).finally(() => {
    repo.dispose();
    rmSync(dir, { recursive: true, force: true });
  });
}

const EMPTY_UPDATE = { providers: ProviderConfigMap.empty(), models: ModelConfigRules.empty() };

/** 编码器的规范形态原文(read 的比较基准)。 */
function canonicalText(): string {
  return JSON.stringify(encodeProviderConfigFile(EMPTY_UPDATE), null, 2);
}

/**
 * 内容合法但键序非规范:把 schemaVersion 挪到末尾。
 * read 的 `JSON.stringify(file.value) === JSON.stringify(encode(...))` 比较会不成立
 * (键序不同),从而触发规范化回写路径。
 */
function nonCanonicalText(): string {
  const canonical = encodeProviderConfigFile(EMPTY_UPDATE) as { schemaVersion: number; config: Record<string, unknown> };
  return JSON.stringify({ config: canonical.config, schemaVersion: canonical.schemaVersion });
}

test("已规范的文件:read 不产生多余写入", async () => {
  await withRepo(async (repo, file) => {
    writeFileSync(file, canonicalText(), "utf8");
    const before = readFileSync(file, "utf8");
    await repo.read();
    assert.equal(readFileSync(file, "utf8"), before, "已规范的文件不应被重写");
  });
});

test("非规范形态:read 回写成规范形态且仍可解码", async () => {
  await withRepo(async (repo, file) => {
    writeFileSync(file, nonCanonicalText(), "utf8");
    const snapshot = await repo.read();
    assert.ok(snapshot, "read 应返回快照");
    assert.equal(readFileSync(file, "utf8"), canonicalText(), "回写结果应是编码器的规范形态");
    // 再读一次不应再触发写入(已达规范形态)
    const afterFirst = readFileSync(file, "utf8");
    await repo.read();
    assert.equal(readFileSync(file, "utf8"), afterFirst, "二次 read 不应重复回写");
  });
});

/**
 * 规范化回写失败(目录只读 → EACCES)不得被误判为"文件无效"。
 *
 * 缺陷形态:read() 的 try 同时包住 #readFile 与 #enqueueCanonicalRewrite,回写抛出的
 * EACCES 落进同一个 catch → #recoverInvalidFile 返回空快照 → 整份供应商配置在内存里
 * 被清零(设置面看到全部自定义供应商消失、路由静默回落官方端点),而盘上的文件其实完好。
 */
test("规范化回写失败:配置不清零,且报的是回写失败而非'文件无效'", async () => {
  const dir = mkdtempSync(join(tmpdir(), "provider-config-ro-"));
  const file = join(dir, "provider_config.json");
  writeFileSync(file, nonCanonicalText(), "utf8");
  // 探测:能在此目录建文件说明权限未生效(常见于 root),该场景无法构造 → 跳过而非假绿
  let probeOk = true;
  try {
    writeFileSync(join(dir, ".probe"), "x", { flag: "wx" });
    rmSync(join(dir, ".probe"), { force: true });
  } catch {
    probeOk = false;
  }
  if (probeOk) {
    chmodSync(dir, 0o555);
    try {
      const recoveryEvents: Array<{ error: unknown; stage?: string }> = [];
      const repo = new NodePersonalProviderConfigRepository({
        filePath: file,
        pollingIntervalMs: false,
        onRecovery: (event) => recoveryEvents.push(event as { error: unknown; stage?: string }),
      });
      try {
        const snapshot = await repo.read();
        assert.ok(snapshot.providers.toJSON() !== undefined, "read 仍应返回快照");
        assert.deepEqual(
          recoveryEvents.map((event) => event.stage),
          ["rewrite"],
          "回写失败必须报成 rewrite,不能报成 invalid(那意味着已降级清零)",
        );
        // 盘上文件未被破坏,仍是可读的合法内容
        assert.ok(readFileSync(file, "utf8").includes("schemaVersion"), "原文件不应被写坏");
      } finally {
        repo.dispose();
        chmodSync(dir, 0o755);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    return;
  }
  rmSync(dir, { recursive: true, force: true });
});

// 注:本用例是**回归护栏**,不是竞态复现。读→比较→写之间几乎没有可插入点,
// 单测无法确定性构造"read 的陈旧回写落在 update 之后"的交错(60 轮施压实测未命中)。
// 真正的保证来自实现本身:回写已排进 updateModuleChain 且写前重读校验。
// 此处守的是"并发读写下 update 的写入不丢"这条不变量,防未来重构把它改回链外。
test("规范化回写与 update 并发:update 的写入留在盘上(护栏)", async () => {
  await withRepo(async (repo, file) => {
    writeFileSync(file, nonCanonicalText(), "utf8");
    // 单轮竞态窗口极窄(读→比较→写之间几乎没有可插入点),故多轮施压:
    // 每轮把文件重置为非规范形态,再并发发起 read + update。
    // 缺陷版会在某一轮用内存里的陈旧 v1 整份回写,盖掉 update 刚写的 v2。
    let updated: { defaultModelSelection?: { modelId?: string } } | undefined;
    for (let i = 0; i < 60; i++) {
      writeFileSync(file, nonCanonicalText(), "utf8");
      const readPromise = repo.read();
      updated = (await repo.update((current) => ({
        ...current,
        defaultModelSelection: { providerId: "p1", modelId: `m-${i}` },
      }))) as { defaultModelSelection?: { modelId?: string } };
      await readPromise;
    }
    const onDisk = JSON.parse(readFileSync(file, "utf8")) as {
      config?: { defaultModelSelection?: { providerId?: string; modelId?: string } };
    };
    assert.equal(
      onDisk.config?.defaultModelSelection?.modelId,
      "m-59",
      `最后一轮 update 写入的激活选择必须留在盘上(读路径的规范化回写不得盖掉它),实际=${readFileSync(file, "utf8")}`,
    );
    assert.equal(updated?.defaultModelSelection?.modelId, "m-59");
  });
});

test("文件不存在:read 返回空快照且不抛", async () => {
  await withRepo(async (repo) => {
    const snapshot = await repo.read();
    assert.equal(snapshot.defaultModelSelection, undefined);
    assert.equal(snapshot.models.rules().length, 0);
  });
});