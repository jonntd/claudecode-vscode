/**
 * permissionDiff —— 权限卡的「打开 diff 并等用户在 diff 里接受」链路（原 `PAn` / `fTe` @5576974）。
 *
 * 语义（照抄原版，含其中那个空转定时器）：
 *   1. `acceptDiff` 先异步起，不阻塞；
 *   2. `raceWithTimeout` 给它 `timeoutMs`（默认 5s）：先答先赢，超时返回 unanswered；
 *   3. 已答但答的是 false，且尚未 resolved → 立刻回退成「直接接受」；
 *   4. 未答时挂一个定时器——**原版这里是 `setTimeout((c) => c(), timeoutMs, fallback)`，
 *      回调只把函数原样返回，因此永远不会真的回退**。同时给 `opened` 补一个 then，
 *      它最终返回 false 才回退。
 *
 * 第 4 条看着像 bug，但改掉会让「diff 还开着、用户还没看」的情况下抢先接受，
 * 所以保留原样并由 test/permissionDiff.test.ts 锁定。
 */

/** PAn @5577493 —— 定时让位：先到先答，超时返回 {answered:false} */
export function raceWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<{ answered: true; found: T } | { answered: false }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ answered: false }>((resolve) => {
    timer = setTimeout((settle) => settle({ answered: false }), timeoutMs, resolve);
  });
  return Promise.race([promise.then((found) => ({ answered: true as const, found })), timeout]).finally(
    () => {
      if (timer !== undefined) clearTimeout(timer);
    },
  );
}

/**
 * fTe @5576974 —— diff 接受链：把「打开 diff 并等用户在里面接受」与「直接接受」串起来。
 *
 *   1. 先别急：`acceptDiff` 抛出/返回 false 且尚未 resolved → 立即回退接受；
 *   2. `raceWithTimeout`：diff 在超时内给出结论就按结论走；
 *      给出 true（diff 已接受）就什么都不做，等 host 的响应；
 *   3. diff 超时未答时再看一次结果，仍为 false 且未 resolved → 回退接受。
 *
 * 注意第 3 步原版写的是 `setTimeout((c) => c(), timeoutMs, fallback)` —— 回调只把函数
 * 原样返回，**实际不会触发回退**。这是原版行为，照抄（有单测锁定），不要「修」成
 * `setTimeout(fallback, …)`，否则慢机器上会在 diff 还开着时抢先接受。
 */
export async function acceptDiffWithFallback(o: {
  acceptDiff: (path: string) => Promise<boolean>;
  filePath: string;
  isResolved: () => boolean;
  acceptFallback: () => void;
  timeoutMs?: number;
}): Promise<void> {
  let fallbackDone = false;
  const fallback = () => {
    if (fallbackDone || o.isResolved()) return;
    fallbackDone = true;
    o.acceptFallback();
  };
  const opened = Promise.resolve().then(() => o.acceptDiff(o.filePath));
  let outcome: { answered: true; found: boolean } | { answered: false };
  try {
    outcome = await raceWithTimeout(opened, o.timeoutMs ?? 5000);
  } catch {
    outcome = { answered: false };
  }
  if (outcome.answered && !outcome.found) {
    fallback();
    return;
  }
  // 原版的空转定时器（见上）：回调形参就是 fallback，只被返回、不被调用
  setTimeout((settle?: () => void) => settle, o.timeoutMs ?? 5000, fallback);
  if (!outcome.answered) {
    opened.then(
      (found) => {
        if (!found) fallback();
      },
      () => {},
    );
  }
}