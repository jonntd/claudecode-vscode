/**
 * findSessionSeed —— 从 teleport 来源会话集合选最佳种子(偏好未归档,其次最近活跃)。
 *
 * 原符号 Qfe @199985-199997(restored/webview/index.pretty.js),逐字对齐:
 *   function Qfe(e, t) {
 *     let n;
 *     for (let i of e) {
 *       if (i.teleportedFromSessionId.value !== t) continue;
 *       if (
 *         n === void 0 ||
 *         (n.archived.value && !i.archived.value) ||
 *         (n.archived.value === i.archived.value && yq(i) > yq(n))
 *       )
 *         n = i;
 *     }
 *     return n;
 *   }
 *
 * 调用点:
 *   - localCopyOf @200410        → Qfe(this.sessions.value, e)
 *   - 远程 teleport 回退 @309106 → let U = Qfe(F, D)
 *     (F = sessions.value,D = pendingRemoteTeleport.value,为 session id 字符串:
 *      310482 Phe(t) / 310672 D.remoteSessionId)
 *
 * 会话字段真身(会话类字段区 @194898-194915,Le = 信号工厂):
 *   lastModifiedTime        = Le(Date.now())  → { value: number }
 *   archived                = Le(!1)          → { value: boolean }
 *   teleportedFromSessionId = Le(void 0)      → { value: string | undefined }
 *   teleportSavedAt         = Le(void 0)      → { value: number | undefined }
 */

/** 近似 signal 的读取形态(与 AppShell.tsx 的 SignalLike 约定一致) */
interface SignalLike<T> {
  value: T;
}

/** findSessionSeed / yq 实际读取的会话字段面(仅列原代码读到的字段) */
export interface TeleportableSession {
  /** 来源会话 id(@194912,Le(void 0)) */
  teleportedFromSessionId: SignalLike<string | undefined>;
  /** 归档态(@194911,Le(!1)) */
  archived: SignalLike<boolean>;
  /** 最近修改时间(@194909,Le(Date.now())) */
  lastModifiedTime: SignalLike<number>;
  /** teleport 保存时间(@194915,Le(void 0)) */
  teleportSavedAt: SignalLike<number | undefined>;
}

/**
 * 活跃度:最近修改时间与 teleport 保存时间的较大者(teleportSavedAt 缺省按 0)。
 * 原符号 yq @199979-199981,逐字对齐:
 *   function yq(e) {
 *     return Math.max(e.lastModifiedTime.value, e.teleportSavedAt.value ?? 0);
 *   }
 */
// 与 recovered/yq.tsx 可能重复,集成时去重
export function yq(e: TeleportableSession): number {
  return Math.max(e.lastModifiedTime.value, e.teleportSavedAt.value ?? 0);
}

/**
 * 从 teleport 来源会话集合选最佳种子(原符号 Qfe @199985-199997):
 * 只考虑 teleportedFromSessionId === teleportFromSessionId 的候选;
 * 未归档优先于归档(条件 `n.archived.value && !i.archived.value`),
 * 同归档态取活跃度(yq)更高者;同活跃度保留先出现者。无匹配返回 undefined。
 */
export function findSessionSeed<S extends TeleportableSession>(
  sessions: readonly S[],
  teleportFromSessionId: string,
): S | undefined {
  let n: S | undefined;
  for (let i of sessions) {
    if (i.teleportedFromSessionId.value !== teleportFromSessionId) continue;
    if (
      n === void 0 ||
      (n.archived.value && !i.archived.value) ||
      (n.archived.value === i.archived.value && yq(i) > yq(n))
    )
      n = i;
  }
  return n;
}
