/**
 * _TEMPLATE-protocol.test —— 协议形状测试骨架（复制本文件改名 .test.ts 后填写）。
 *
 * 本模板把 run-tests 门禁对该层测试的全部硬性契约固化为可运行骨架：
 *   1. jsdom 必须用 jsdom 自带 MessageEvent（Node 全局的会被拒收）——见 JMessageEvent;
 *   2. 门面 await 边界之后才出站——断言前必须 await flush();
 *   3. 出站信封捕获:替换 stores.connection.api.postMessage;
 *   4. 响应回注:{type:"from-extension",message:{type:"response",requestId,response}};
 *   5. 1:1 断言用 JSON.stringify 严格相等(undefined 键=线路丢弃语义);
 *   6. 测试结束 dispose engineSurface(boot+create)——否则 ENGINE_IDLE_TIMEOUT 20s
 *      滞留 node --test → 门禁 300s 超时假红;
 *   7. 通道 id 动态生成 st-*——断言 payload.channelId === envelope.channelId,
 *      或 session.__setClaudeChannelId("ch") 直设;
 *   8. 建完必须登记进 scripts/run-tests.mjs entry 清单(doc-lint gate 0 强制)。
 *
 * 模板用例本身应保持通过:复制后先 node 单跑确认骨架绿,再改为目标语义。
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://localhost/" });
const g = globalThis as Record<string, unknown>;
for (const k of ["window", "document", "navigator", "MessageEvent", "CustomEvent"]) {
  if (g[k] === undefined) g[k] = (dom.window as unknown as Record<string, unknown>)[k];
}
// jsdom 自带 MessageEvent(宿主回注必须用它,Node 全局的会被拒收)
const JMessageEvent = dom.window.MessageEvent;

async function flush() {
  await new Promise((r) => setTimeout(r, 0));
}

describe("TEMPLATE 骨架自检(复制后替换)", () => {
  it("信封捕获 → 回注 → 断言 的完整回路", async () => {
    // 真实用法示例:
    //   const { createStores } = await import("../store");
    //   const stores = createStores();
    //   const envelopes = [];
    //   stores.connection.api.postMessage = (m) => envelopes.push(structuredClone(m));
    //   // ...调用门面方法...
    //   await flush();
    //   const req = envelopes.find((e) => e.type === "request");
    //   window.dispatchEvent(new JMessageEvent("message", {
    //     data: { type: "from-extension", message: { type: "response", requestId: req.requestId, response: { ... } } },
    //   }));
    //   await flush();
    //   assert.equal(JSON.stringify(payload), JSON.stringify({ ...原版逐字节形状 }));
    assert.ok(typeof JMessageEvent === "function", "JMessageEvent 可用");
    await flush();
  });
});
