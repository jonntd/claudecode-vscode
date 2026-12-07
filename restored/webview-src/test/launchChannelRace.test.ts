/**
 * launchChannelRace.test —— 通道启动的并发去重。
 *
 * 背景(2026-12-06 审计):launchChannel 的幂等守卫靠 `streams.has(claudeChannelId)`,
 *   但 streams.set 发生在 `await Promise.resolve()` 之后。同一微任务批次内的第二个
 *   调用者(boot 时 preloadConnection 的两个 then 回调 / 同批两个 sessionQuery)会看到
 *   claudeChannelId 已置而 streams 还空 → 守卫失效 → 拉起第二个 CLI 进程;败者成孤儿
 *   通道,其帧被 readChannel 的 `channel !== claudeChannelId` 静默丢弃 →
 *   用户消息发进孤儿通道、界面永不回复、busy 卡死。
 *
 * 语义:同一批次内的并发启动必须复用同一次(只出站一条 launch_claude)。
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { flushBootSession, installDefaultVsCodeHost } from "./setup";
import { createStores } from "../store";

interface RaceSession {
  __launchChannel: () => Promise<string>;
  __setClaudeChannelId: (v: string | undefined) => void;
  engineSurface?: { dispose(): void };
}

describe("launchChannel 并发去重", () => {
  it("同一微任务批次内的两次启动只出站一条 launch_claude", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    const envelopes: Array<Record<string, unknown>> = [];
    stores.connection.api.postMessage = (m: unknown) => {
      envelopes.push(structuredClone(m as Record<string, unknown>));
    };
    await flushBootSession();

    const session = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as RaceSession | null;
    assert.ok(session, "boot 应已激活会话");
    try {
      // 先清空通道:boot 已拉起一条,守卫会直接早退而测不到竞态。清空后
      // claudeChannelId === undefined → 守卫必然走到启动分支。
      session.__setClaudeChannelId(undefined);
      // boot 自己那条 launch_claude 已出站,只数此后的增量。
      const launchesBefore = envelopes.filter((e) => e.type === "launch_claude").length;
      // 关键:两次调用之间不 await —— 复现"同一微任务批次内第二个调用者看到
      // claudeChannelId 已置但 streams 还空"的窗口。
      const first = session.__launchChannel();
      const second = session.__launchChannel();

      const [a, b] = await Promise.all([first, second]);
      assert.equal(a, b, "并发启动必须复用同一通道 id");

      const launches = envelopes.filter((e) => e.type === "launch_claude");
      assert.equal(
        launches.length - launchesBefore,
        1,
        `并发启动只应新增一条 launch_claude,实际新增 ${launches.length - launchesBefore} 条`,
      );
    } finally {
      session.engineSurface?.dispose();
    }
  });

  it("启动完成后的再次调用被幂等守卫挡住", async () => {
    installDefaultVsCodeHost();
    const stores = createStores();
    const envelopes: Array<Record<string, unknown>> = [];
    stores.connection.api.postMessage = (m: unknown) => {
      envelopes.push(structuredClone(m as Record<string, unknown>));
    };
    await flushBootSession();

    const session = (stores.sessions.activeSession as unknown as { peek(): unknown }).peek() as RaceSession | null;
    assert.ok(session, "boot 应已激活会话");
    try {
      const first = await session.__launchChannel();
      await flushBootSession();
      const second = await session.__launchChannel();
      assert.equal(first, second, "已建立的通道应被幂等守卫复用");

      const launches = envelopes.filter((e) => e.type === "launch_claude");
      assert.equal(launches.length, 1, `幂等守卫应挡住二次出站,实际 ${launches.length} 条`);
    } finally {
      session.engineSurface?.dispose();
    }
  });
});