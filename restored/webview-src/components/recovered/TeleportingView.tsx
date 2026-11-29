/**
 * TeleportingView —— teleport 进行中视图(1:1 转写)。
 *
 * 原版符号(压缩名,行号为 restored/webview/index.pretty.js):
 *   UFt @308750-308785 —— 本组件主体。teleport 进行中时挂出的头部视图:
 *     旋转 spinner + "Teleporting session…" + 会话摘要 + 远端仓库 meta。
 *   UA @308744-308750 —— 本组件样式模块(AsP4Bg);已还原为
 *     webview-src/styles.ts:1129 stylesAsP4Bg,5 个键与哈希逐字一致,直接
 *     import,不再内联。
 *   BFn/zFn @308748 —— spinner 刷新间隔 16ms / 一整圈时长 1000ms
 *     (进度角 = (elapsed / zFn) * 360,即每秒转一圈)。
 *   B/Z = useState/useEffect(index.pretty.js:181/160)。
 *   m/k = react-jsx automatic runtime 的 jsx/jsxs(两者在 bundle 内同为
 *     kkt @254959),转写为 JSX 字面。
 *   Ae() @308786 = React 模块 init 样板(全文 199 处),非组件语义,不转写。
 *
 * 原版引用点:309309 m(UFt, { session: e.teleportingSession.value }) ——
 *   teleportingSession 非空时渲染于 kl.sessionBody 内;teleport 完成/放弃后
 *   由调用点清空该信号切回普通会话视图。
 *
 * 会话面(原 Session 类字段 @194957 summary = Le(void 0) /
 *   @194916 remoteRepo = Le(void 0)):本组件只读两个信号的 .value。
 *   remoteRepo 值形状见原 195690 { owner, name, branch } 与 309041 的
 *   owner/name 比较。
 *
 * 逐字对齐说明:
 *   - `summary && <div>` 与 `(branch || repoSlug) && <div>` 原样保留
 *     (summary 为 "" 或两者皆缺省时不渲染,原版字面行为)。
 *   - meta 子节点为数组 [repoSlug, branch ? ` · ${branch}` : ""]:
 *     repoSlug 可为 undefined(React 跳过),branch 缺省时第二项为空串。
 *   - spinner 进度用 setState 直接赋数值(非 updater 函数),原样保留。
 */

import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { stylesAsP4Bg } from "../../styles";

/** 原 UA @308744(AsP4Bg)—— 真身 webview-src/styles.ts:1129 stylesAsP4Bg */
const UA = stylesAsP4Bg;
/** 原 BFn @308748 —— 刷新间隔(ms) */
const BFn = 16;
/** 原 zFn @308748 —— 一整圈时长(ms) */
const zFn = 1000;

/** 结构化信号面(原版为 Le() 创建的信号,本组件只读 .value)。 */
export interface TeleportingSignalLike<T> {
  value: T;
}

/** remoteRepo 值面(原 Session.remoteRepo,形状见原 195690)。 */
export interface TeleportRemoteRepo {
  owner: string;
  name: string;
  branch: string;
}

/** session 结构面(原 Session 类,本组件只触碰 summary/remoteRepo)。 */
export interface TeleportingSessionLike {
  summary: TeleportingSignalLike<string | undefined>;
  remoteRepo: TeleportingSignalLike<TeleportRemoteRepo | undefined>;
}

export interface TeleportingViewProps {
  session: TeleportingSessionLike;
}

/** 原 UFt @308750-308785 —— teleport 进行中视图(summary/remoteRepo 头部) */
export function TeleportingView({ session }: TeleportingViewProps): ReactElement {
  /** 原 t = e.summary.value */
  const summary = session.summary.value;
  /** 原 n = e.remoteRepo.value */
  const remoteRepo = session.remoteRepo.value;
  /** 原 i = n?.branch */
  const branch = remoteRepo?.branch;
  /** 原 o = n ? `${n.owner}/${n.name}` : void 0 */
  const repoSlug = remoteRepo
    ? `${remoteRepo.owner}/${remoteRepo.name}`
    : undefined;
  /** 原 [r, s] = B(0) —— spinner 当前角度(deg) */
  const [angle, setAngle] = useState(0);

  useEffect(() => {
    /** 原 a = performance.now() */
    const start = performance.now();
    const handle = setInterval(() => {
      /** 原 c = performance.now() - a;s((c / zFn) * 360) */
      const elapsed = performance.now() - start;
      setAngle((elapsed / zFn) * 360);
    }, BFn);
    return () => clearInterval(handle);
  }, []);

  return (
    <div className={UA.container}>
      <div className={UA.header}>
        <div
          className={UA.spinner}
          style={{ transform: `rotate(${angle}deg)` }}
        />
        Teleporting session…
      </div>
      {summary && <div className={UA.sessionName}>{summary}</div>}
      {(branch || repoSlug) && (
        <div className={UA.meta}>
          {repoSlug}
          {branch ? ` · ${branch}` : ""}
        </div>
      )}
    </div>
  );
}
