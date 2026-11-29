/**
 * sessionEvictionLanes —— 每会话驱逐车道缓存（write/read lanes + 文件身份 dev/ino 污染逻辑）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [3372-3462]  写权限暂存（驱逐车道）  Z2 → WritePermissionStash
 *   - [3463-3465]  车道键帮手              Y2 → laneKey
 *   - [3466-3469]  X2 模块 init：Hoe → PERMISSION_STASH_EVICTED（Symbol("permission-stash-evicted")）
 *
 * 同区间跳过/归他批次的部分：
 *   - [3470-3483]  错误报告接线 Woe/Koe + Ch —— 已由 src/core/noWorkingDirError.ts 还原。
 *   - [3484-3605]  根会话工厂 qoe / 项目覆写 iR / 会话上下文工厂 Voe —— 已由
 *                  src/core/sessionContext.ts 还原（槽位装配处 `new Z2()` @3557 对应本类）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   Z2   → WritePermissionStash
 *   Y2   → laneKey（`${e}\x00${t}` 组合键）
 *   Hoe  → PERMISSION_STASH_EVICTED
 *   X2   → （init 模块：Hoe 赋值）
 *
 * TODO(接线): Voe 装配（@3557）以 `new Z2()` 填充 writePermissionStash 槽位（fork 会话
 *   复用 root）——见 sessionContext.ts 的 SessionSlotFactories。
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - 双车道 write/read，entriesCap 默认 256、evictedKeysCap 默认 1048576
 *   - stash：已驱逐键（或车道污染）直接吞掉写入；键已存在时取新旧集合交集收窄；
 *     容量满按插入序驱逐，evicted 集超上限时车道整体污染并删最旧驱逐键
 *   - consume：miss 时若能从 evicted 集删除（或车道已污染）则返回
 *     PERMISSION_STASH_EVICTED 哨兵；随后按 `${e}\x00` 前缀清扫同 e 全部键；
 *     read 车道消费时同时清除该 e 的文件身份表
 *   - stashIdentity：同一 (e,t) 已有身份时 dev/ino 不一致（或任一侧为 null）→ 永久置 null 污染；
 *     新建身份受 identitiesEvicted/identitiesPoisoned 污染面影响（污染面下只记 null）
 *   - takeIdentity：取出即删，身份内表空时删外层
 */

/** 车道名（write/read 双车道）。 */
export type EvictionLaneName = "write" | "read";

/** 车道内暂存载荷（跨批次类型，按原样透传；stash 支持按集合交集收窄）。 */
export type StashEntry = unknown[];

/** 文件身份（dev/ino；类内自证比较字段）。 */
export interface FileIdentity {
  dev: number;
  ino: number;
}

/** 身份表值：正常身份或 null（null 即永久污染）。 */
export type IdentityValue = FileIdentity | null;

/** 身份表外层值：内层 Map 或 undefined。 */
export type IdentityLane = Map<string, IdentityValue>;

/**
 * `Y2` → laneKey（@3463-3465）：`e` 与 `t` 以 NUL 连接的组合键。
 * consume 的前缀清扫键为 `${e}\x00`。
 */
function laneKey(first: string, second: string): string {
  return `${first}\x00${second}`;
}

/**
 * `Hoe` → PERMISSION_STASH_EVICTED（@3468，X2 模块 init 赋值）：
 * consume 在"键曾存在但已被驱逐（或车道污染）"时返回的哨兵。
 */
export const PERMISSION_STASH_EVICTED: unique symbol = Symbol("permission-stash-evicted");

/** consume 返回值：命中载荷、驱逐哨兵或未见过（undefined）。 */
export type ConsumeResult = StashEntry | typeof PERMISSION_STASH_EVICTED | undefined;

/**
 * `Z2`（@3372-3462）：每会话写权限暂存（驱逐车道缓存）。
 * write/read 双车道 Map + 驱逐键 Set + 车道污染标记；并行的 identities 表按
 * 文件身份（dev/ino）记录，配 identitiesEvicted/identitiesPoisoned 污染面。
 */
export class WritePermissionStash {
  entriesCap: number;
  evictedKeysCap: number;
  lanes = { write: new Map<string, StashEntry>(), read: new Map<string, StashEntry>() };
  evicted = { write: new Set<string>(), read: new Set<string>() };
  poisoned = { write: false, read: false };
  identities = new Map<string, IdentityLane>();
  identitiesEvicted = new Set<string>();
  identitiesPoisoned = false;

  constructor(entriesCap = 256, evictedKeysCap = 1048576) {
    this.entriesCap = entriesCap;
    this.evictedKeysCap = evictedKeysCap;
  }

  /**
   * 暂存一条目。e 为 undefined 时直接忽略；
   * 键已被驱逐（或车道污染）时吞掉；键已存在时把旧条目收窄为与新条目集的交集；
   * 容量满时按插入序驱逐最旧键（evicted 集超上限时污染车道并淘汰最旧驱逐键）。
   */
  stash(first: string | undefined, second: string, entry: StashEntry, lane: EvictionLaneName = "write"): void {
    if (first === void 0) return;
    const laneMap = this.lanes[lane],
      evictedSet = this.evicted[lane],
      key = laneKey(first, second);
    if (evictedSet.has(key)) return;
    const existing = laneMap.get(key);
    if (existing !== void 0) {
      const keep = new Set(entry);
      laneMap.set(
        key,
        existing.filter((item) => keep.has(item)),
      );
      return;
    }
    if (laneMap.size >= this.entriesCap) {
      const oldest = laneMap.keys().next().value;
      if (oldest !== void 0) {
        if (
          (laneMap.delete(oldest),
          evictedSet.add(oldest),
          evictedSet.size > this.evictedKeysCap)
        ) {
          this.poisoned[lane] = true;
          const evictedOldest = evictedSet.values().next().value;
          if (evictedOldest !== void 0) evictedSet.delete(evictedOldest);
        }
      }
    }
    laneMap.set(key, entry);
  }

  /** 该 (e,t) 键当前是否在指定车道持有条目（e 为 undefined 时恒 false）。 */
  holds(first: string | undefined, second: string, lane: EvictionLaneName = "write"): boolean {
    return first !== void 0 && this.lanes[lane].has(laneKey(first, second));
  }

  /**
   * 记录文件身份。已有身份时 dev/ino 不一致（或任一侧为 null）→ 永久置 null；
   * 首次记录受污染面影响：e 已被驱逐或整体已污染时只记 null，并按身份表容量驱逐/污染。
   */
  stashIdentity(first: string | undefined, second: string, identity: IdentityValue): void {
    if (first === void 0) return;
    let lane = this.identities.get(first);
    const existing = lane?.get(second);
    if (lane !== void 0 && existing !== void 0) {
      if (existing === null || identity === null || existing.dev !== identity.dev || existing.ino !== identity.ino)
        lane.set(second, null);
      return;
    }
    const poisoned = this.identitiesEvicted.has(first) || this.identitiesPoisoned;
    if (lane === void 0) {
      if (!poisoned && this.identities.size >= this.entriesCap) {
        const oldest = this.identities.keys().next().value;
        if (oldest !== void 0) {
          if (
            (this.identities.delete(oldest),
            this.identitiesEvicted.add(oldest),
            this.identitiesEvicted.size > this.evictedKeysCap)
          ) {
            this.identitiesPoisoned = true;
            const evictedOldest = this.identitiesEvicted.values().next().value;
            if (evictedOldest !== void 0) this.identitiesEvicted.delete(evictedOldest);
          }
        }
      }
      ((lane = new Map()), this.identities.set(first, lane));
    }
    lane.set(second, poisoned ? null : identity);
  }

  /** 取走文件身份（取出即删；内层表空时删外层）。e 为 undefined 时无操作。 */
  takeIdentity(first: string | undefined, second: string): IdentityValue | undefined {
    if (first === void 0) return;
    const lane = this.identities.get(first),
      identity = lane?.get(second);
    if (lane?.delete(second) && lane.size === 0) this.identities.delete(first);
    return identity;
  }

  /**
   * 消费车道条目：命中返回载荷；miss 但能从驱逐集删除（或车道已污染）返回
   * PERMISSION_STASH_EVICTED 哨兵。随后按 `${e}\x00` 前缀清扫该 e 的全部键；
   * read 车道同时清除该 e 的文件身份表（identitiesEvicted 一并清除）。
   */
  consume(first: string | undefined, second: string, lane: EvictionLaneName = "write"): ConsumeResult {
    if (first === void 0) return;
    const laneMap = this.lanes[lane],
      key = laneKey(first, second),
      entry = laneMap.get(key),
      wasEvicted = entry === void 0 && (this.evicted[lane].delete(key) || this.poisoned[lane]),
      prefix = `${first}\x00`;
    for (const candidate of laneMap.keys()) if (candidate.startsWith(prefix)) laneMap.delete(candidate);
    if (lane === "read") (this.identities.delete(first), this.identitiesEvicted.delete(first));
    if (wasEvicted) return PERMISSION_STASH_EVICTED;
    return entry;
  }
}
