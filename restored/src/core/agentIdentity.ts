/**
 * agentIdentity —— 引擎槽位（F2）+ 主 agent id/项目目录惰性记录（$2）。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [3150-3158]  引擎槽位               F2 → EngineStore
 *   - [3159-3171]  会话身份槽位           $2 → AgentIdentity
 *   - [3172-3174]  $oe 模块 init —— 仅 `my()` 装配调用（my = 正则常量模块 @987-990，
 *                  属其他 Phase-1 批次；对运行时无独立可观察状态 → 跳过，见省略清单）
 *
 * 同区间跳过/归他批次的部分：
 *   - [3144-3149]  nrt/rrt 常量 + Foe 模块 init —— 消费方为 U2（SubagentSidecarState），
 *                  已由 src/core/interactionTracker.ts 还原（ARM_GATE_EVENT_NAMES /
 *                  SIDECAR_READ_AHEAD_CAP）。
 *
 * 原始压缩符号 → 新命名对照表：
 *   F2   → EngineStore
 *   $2   → AgentIdentity
 *   rR   → identityOf（@981-983，ji 模块内的恒等函数；此处本地还原，TODO(接线) 合并）
 *
 * 可观察契约（与原 bundle 逐字一致）：
 *   - $2.mainAgentId(e)：`this.#e ??= rR(e)` —— 惰性记录首个传入 id（rR 为恒等），
 *     之后无论传入什么都返回首记值
 *   - F2 只有 current 读取与 adopt 接收，无 reset
 *
 * TODO(接线): Voe 装配（engineStore@3536 / identity@3539）以 `new F2()/new $2()` 填充
 *   槽位（fork 会话复用 root）——见 sessionContext.ts 的 SessionSlotFactories。
 */

/* ------------------------------------------------------------------ */
/* rR（@981-983）恒等帮手                                              */
/* ------------------------------------------------------------------ */

/**
 * `rR` → identityOf（@981-983）：恒等函数（原属 ji 模块）。
 * TODO(接线): 与原 ji 模块合并时直接复用该实现。
 */
function identityOf(value: string): string {
  return value;
}

/* ------------------------------------------------------------------ */
/* F2（@3150-3158）引擎槽位                                            */
/* ------------------------------------------------------------------ */

/** 会话引擎实例（跨批次类型，按原样透传）。 */
export type SessionEngine = unknown;

/**
 * `F2`（@3150-3158）：引擎槽位。
 * current 读取 + adopt 接收；无 reset（fork 会话与 root 共享同一实例）。
 */
export class EngineStore {
  #current: SessionEngine = void 0;

  get current(): SessionEngine {
    return this.#current;
  }

  adopt(engine: SessionEngine): void {
    this.#current = engine;
  }
}

/* ------------------------------------------------------------------ */
/* $2（@3159-3171）主 agent id / 项目目录                              */
/* ------------------------------------------------------------------ */

/**
 * `$2`（@3159-3171）：主 agent id 与项目目录的惰性记录槽位。
 * mainAgentId 首次调用时以 rR（恒等）记录传入 id，此后恒返回首记值；
 * projectDir 由装配层替换记录。
 */
export class AgentIdentity {
  #mainAgentId: string | null = null;
  #projectDir: string | null = null;

  mainAgentId(sessionId: string): string {
    // 原文：`return ((this.#e ??= rR(e)), this.#e);`（逗号表达式等价展开）
    this.#mainAgentId ??= identityOf(sessionId);
    return this.#mainAgentId;
  }

  projectDir(): string | null {
    return this.#projectDir;
  }

  replaceProjectDir(dir: string | null): void {
    this.#projectDir = dir;
  }
}
