/**
 * thinkingEstimate.test —— thinking token 估算器（原 `hQt` @3721708）差分对拍。
 *
 * 参照实现是原 bundle 里那段逐字搬来的代码；断言全是「我方 === 参照」。
 * 这条链路的特点是「值变大时线性插值、变小时立刻跳」——很多手写实现会漏掉
 * 「同值不更新时间戳」和「undefined 不清 from/fromAt」这两处细节。
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { createEstimator } from "../components/ThinkingBlock";

/* ── 参照实现（原 bundle @3721678–3721708 逐字） ─────────────────── */
const DQT = 300;
const UKE = 3000;
const UQT = 1200;

function referenceEstimator() {
  let e: number | undefined;
  let t = 0;
  let n = 0;
  let i = 0;
  let o: number | undefined;
  function r(a: number): number | undefined {
    if (e === undefined) return;
    if (i <= 0) return e;
    const l = Math.min(1, (a - n) / i);
    return Math.floor(t + (e - t) * l);
  }
  function s(a: number | undefined, l: number): void {
    if (a === undefined) {
      e = undefined;
      i = 0;
      o = undefined;
      return;
    }
    if (a === e) return;
    if (e === undefined) {
      t = 0;
      n = l;
      i = UQT;
      e = a;
      o = l;
      return;
    }
    if (a < e) {
      e = a;
      i = 0;
      o = l;
      return;
    }
    const c = o === undefined ? UKE : l - o;
    t = r(l) ?? a;
    n = l;
    i = Math.min(UKE, Math.max(DQT, c));
    e = a;
    o = l;
  }
  return { update: s, valueAt: r };
}
/* ──────────────────────────────────────────────────────────────── */

type Estimator = ReturnType<typeof createEstimator>;

function runScript(est: Estimator, script: Array<[number | undefined, number]>, probes: number[]) {
  const seen: Array<number | undefined> = [];
  for (const [value, at] of script) est.update(value, at);
  for (const at of probes) seen.push(est.valueAt(at));
  return seen;
}

const SCRIPTS: Array<{ name: string; script: Array<[number | undefined, number]>; probes: number[] }> = [
  {
    name: "首值 → 1200ms 内的插值爬坡",
    script: [[1000, 0]],
    probes: [0, 300, 600, 900, 1200, 2000],
  },
  {
    name: "连续上涨（每 500ms 上报）",
    script: [
      [1000, 0],
      [2000, 500],
      [3000, 1000],
    ],
    probes: [0, 250, 500, 750, 1000, 1500, 3000],
  },
  {
    name: "上涨后回落（直接跳，不插值）",
    script: [
      [1000, 0],
      [2000, 1000],
      [800, 1500],
    ],
    probes: [1500, 1600, 2000],
  },
  {
    name: "同值重复上报不刷新时间戳",
    script: [
      [1000, 0],
      [1000, 600],
      [1000, 1200],
    ],
    probes: [0, 600, 1200, 2400],
  },
  {
    name: "置 undefined 再恢复",
    script: [
      [1000, 0],
      [undefined, 500],
      [5000, 800],
    ],
    probes: [500, 700, 800, 1400, 2000],
  },
  {
    name: "长时间间隔（span 被夹到 3000）",
    script: [
      [1000, 0],
      [9000, 9000],
    ],
    probes: [9000, 10500, 12000, 20000],
  },
  {
    name: "极短间隔（span 被夹到 300）",
    script: [
      [1000, 0],
      [1500, 40],
    ],
    probes: [40, 100, 200, 340, 500],
  },
  {
    name: "未更新就查询",
    script: [],
    probes: [0, 1000],
  },
];

test("createEstimator 与原版 hQt 逐点等价（8 组脚本）", () => {
  for (const { name, script, probes } of SCRIPTS) {
    const ours = runScript(createEstimator(), script, probes);
    const ref = runScript(referenceEstimator(), script, probes);
    assert.deepEqual(ours, ref, name);
  }
});
