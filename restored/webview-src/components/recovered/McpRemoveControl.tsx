/**
 * components/recovered/McpRemoveControl.tsx —— 移除服务器两段式确认控件(1:1 还原)。
 *
 * 原始符号(restored/webview/index.pretty.js,行号即锚点):
 *   yDt  @282970-282984  function yDt({ serverName: e, scope: t, disabled: n, removing: i, onRemove: o }) {
 *                          if (!IRn(t)) return null;
 *                          return m($W, { confirmText: `Remove ${Lt(e)} from ${t} config?`,
 *                                         disabled: n, removing: i, onRemove: () => o(e, t) });
 *                        }
 *   $W   @282934-282969  两段式确认按钮:初始态单个 danger 按钮(label 默认 "Remove");
 *                        确认态 k("div",{className:Ee.confirmRemoveRow}) = confirmText span
 *                        + 确认按钮(onClick 直传 onRemove,disabled 用 disabled prop,
 *                          文案 removing ? busyLabel : confirmLabel)+ Cancel 按钮(回退初始态)。
 *   IRn  @282931-282933  scope 白名单:e === "local" || e === "user" || e === "project"。
 *   Lt   @178734-178742  bidi 清洗(经 Ay @178750-178765 递归;KWt @178733 =
 *                        /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g,命中 → \uXXXX 转义)。
 *
 * 交叉验证(build 产物 restored/webview/index.js,即本 ask 的 build@243259):
 *   McpRemoveButton @243226-243258、McpRemoveControl @243259-243277、ltEscape @243148 为同一对符号
 *   的可读名版本。两处实现差异(build 是另一构建产物,均按锚点 pretty.js 转写,仅记录):
 *     - build McpRemoveControl 多一道 `serverName === void 0` 早退;pretty.js yDt 无此检查(未定义
 *       serverName 经 Lt 透传,确认文案呈现 "undefined")——按锚点,不加早退;
 *     - build McpRemoveButton 确认态只有确认按钮(点击先 setConfirming(false) 再 onRemove(),
 *       disabled=removing);pretty.js $W 确认态渲染 confirmRemoveRow 三件套,确认点击直接
 *       onRemove(i) 不回退状态,disabled 用 disabled prop(t)。
 *
 * 调用点:McpDialog.tsx:904(原 m(yDt, {...}, Re.name) @284895-284906,onRemove 落到 $n);
 *   $W 另被 hooks 移除(@283584,confirmText "Remove this hook from … settings?")与插件键删除
 *   (@285777,label "Delete" / "Confirm delete" / "Deleting…")复用 —— 本文件顺带导出
 *   McpRemoveButton,集成时去重。
 *
 * 依赖映射(ask 丢失名单为 [];以下符号均无 recovered/ 导出副本,完整转写进本文件):
 *   $W  → McpRemoveButton(可读名来自 build@243226;原压缩名 $W)—— 导出,集成时去重
 *   IRn/Lt/Ay/KWt → 私有转写(与 store.ts LtSanitize @439、ChatAreaParts.tsx Lt @2249、
 *       SkillsDialog/PluginsDialog/PermissionRulesPanel 的 KWt 私有副本重复,集成时去重)
 *   Ee(IHCQeQ CSS 模块)@278580-278635 → 本文件内联所需 4 键(完整表 54 类,styles.ts 未收录,
 *       McpDialog.tsx 顶部已有内联副本,集成时去重)
 *   m/k = jsx/jsxs、B = useState(react) → 字面 JSX + useState(McpDialog.tsx 头注同款映射)
 */

import { useState } from "react";

/** IRn @282931-282933 —— scope 白名单(仅 local/user/project 三种范围提供移除控件);
 * 2026-11-17 起作类型谓词:原体形参未注解(可收到 undefined),守卫后即窄化为三值 ——
 * 谓词只是给这一检查命名,不改运行时行为。 */
function IRn(scope: string | undefined): scope is "local" | "user" | "project" {
  return scope === "local" || scope === "user" || scope === "project";
}

/** KWt @178733 —— bidi 双向控制符集(ALM/LRM/RLM/LRE-RLE-LRO-RLO-PDF/LRI-RLI-FSI-PDI) */
const KWt = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/** Ay @178750-178765 —— 值遍历:字符串映射;数组逐项;对象逐键递归(键名不改写,n=false);其余透传 */
function Ay<T>(value: T, map: (text: string) => string): T {
  if (typeof value === "string") return map(value) as unknown as T;
  if (Array.isArray(value)) return value.map((item) => Ay(item, map)) as unknown as T;
  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value))
      Object.defineProperty(result, key, {
        value: Ay(entry, map),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    return result as unknown as T;
  }
  return value;
}

/** Lt @178734-178742 —— bidi 清洗:命中 KWt 的字符 → \uXXXX 转义(大写十六进制,4 位补零) */
function Lt<T>(value: T): T {
  return Ay(value, (text) =>
    text.replace(
      KWt,
      (ch) => `\\u${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
    ),
  );
}

/** Ee @278580-278635(IHCQeQ CSS 模块)—— 本控件所需 4 键子集(完整表见 McpDialog.tsx 内联副本) */
const Ee = {
  actionButton: "actionButton_IHCQeQ",
  dangerButton: "dangerButton_IHCQeQ",
  confirmRemoveRow: "confirmRemoveRow_IHCQeQ",
  confirmRemoveText: "confirmRemoveText_IHCQeQ",
} as const;

/** McpRemoveButton props(原 $W 形参;除 confirmText/onRemove 外均可省略,缺省同原版默认值) */
export interface McpRemoveButtonProps {
  /** 确认态文案(原 e) */
  confirmText: string;
  /** 全按钮禁用(原 t;缺省 → 不禁用) */
  disabled?: boolean;
  /** 移除进行中(原 n;true 时确认按钮文案换 busyLabel,不改变 disabled) */
  removing?: boolean;
  /** 确认移除回调(原 i;确认按钮 onClick 直传 —— 原版会把 MouseEvent 传入,现调用点均为无参闭包) */
  onRemove: () => void;
  /** 初始态按钮文案(原 o,默认 "Remove") */
  label?: string;
  /** 确认态确认按钮文案(原 r,默认 "Confirm remove") */
  confirmLabel?: string;
  /** 确认态确认按钮 busy 文案(原 s,默认 "Removing…") */
  busyLabel?: string;
}

/**
 * $W @282934-282969(可读名 McpRemoveButton 来自 build@243226)—— 两段式确认按钮。
 * // 与 recovered/<名>.tsx 可能重复,集成时去重(hooks/插件键两处调用 @283584/@285777)
 */
export function McpRemoveButton({
  confirmText,
  disabled,
  removing,
  onRemove,
  label = "Remove",
  confirmLabel = "Confirm remove",
  busyLabel = "Removing…",
}: McpRemoveButtonProps) {
  const [confirming, setConfirming] = useState(false); // 原 let [a, l] = B(!1)
  if (!confirming)
    return (
      <button
        className={`${Ee.actionButton} ${Ee.dangerButton}`}
        onClick={() => setConfirming(true)} // 原 () => l(!0)
        disabled={disabled}
      >
        {label}
      </button>
    );
  return (
    <div className={Ee.confirmRemoveRow}>
      <span className={Ee.confirmRemoveText}>{confirmText}</span>
      <button
        className={`${Ee.actionButton} ${Ee.dangerButton}`}
        onClick={onRemove} // 原 onClick: i(直传,确认后不回退 confirming)
        disabled={disabled}
      >
        {removing ? busyLabel : confirmLabel}
      </button>
      <button className={Ee.actionButton} onClick={() => setConfirming(false)} disabled={disabled}>
        Cancel
      </button>
    </div>
  );
}

/** McpRemoveControl props(原 yDt 形参;调用点 McpDialog.tsx:904) */
export interface McpRemoveControlProps {
  /** 服务器名(原 e;进入确认文案前经 Lt 清洗) */
  serverName: string;
  /** 配置范围(原 t;可缺省 —— 原 McpDialog 调用点即传 string|undefined,
   * 非 local/user/project → 返回 null 不渲染) */
  scope: string | undefined;
  /** 禁用(原 n;透传给 McpRemoveButton) */
  disabled?: boolean;
  /** 移除进行中(原 i;透传) */
  removing?: boolean;
  /** 确认移除回调(原 o;签名 (serverName, scope),由 yDt 闭包补参) */
  onRemove: (serverName: string, scope: string) => void;
}

/** yDt @282970-282984 —— 移除服务器两段式确认控件;scope 白名单外返回 null */
export function McpRemoveControl({
  serverName,
  scope,
  disabled,
  removing,
  onRemove,
}: McpRemoveControlProps) {
  if (!IRn(scope)) return null; // 原 if (!IRn(t)) return null;
  return (
    <McpRemoveButton
      confirmText={`Remove ${Lt(serverName)} from ${scope} config?`}
      disabled={disabled}
      removing={removing}
      onRemove={() => onRemove(serverName, scope)}
    />
  );
}
