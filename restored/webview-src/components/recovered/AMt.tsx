/**
 * components/recovered/AMt.tsx —— 命令菜单弹层(1:1 转写)。
 *
 * 原始符号(pretty.js 行号,restored/webview/index.pretty.js):
 *   AMt @292092-292383  命令菜单弹层(锚点本体;ask 写 291L,实为 292 行,
 *                       与 nU 同属一个 var 链:`var nU = Vt(...), AMt = (...) => {...};`)
 *   nU  @292045-292091  命令行(= Vt(forwardRef),本文件转写并 export 为 CommandRow)
 *   El  @292015-292033  命令菜单样式(G_S7FQ 族 17 键)—— 与 styles.ts 的
 *                       keybindingDialog 逐字全等,直接 import
 *   rle @292034         过滤输入样式(filterInput_90gk3A,单键)—— styles.ts 未收录,
 *                       本地定义(与 ../SmallComponents 的 styles90gk3A、
 *                       recovered/SessionsDialog.tsx 的 filterInputStyles 重复,
 *                       集成时统一去重)
 *   J7  @292035 / TMt @292039 / LMt @292036-292038  listbox id 常量与 option id 生成
 *   ANn @292040-292044  option id 里的 query 转义
 *   RMt @292384-292386  onMouseDown preventDefault(保住 input 焦点)
 *   DNn @292387 / NNn @292388-292393  非过滤模式下隐藏 "Slash Commands" 分组
 *   MNn @292394 / PNn @292395-292398  suppress 模式下 query 是否精确命中命令
 *   ONn @292399-292446  有 query 时的 Fuse 全局搜索分组(机器提取,逐字)
 *   IMt @292007-292014 / EMt @292006  分隔符归一化的精确匹配
 *   eTe @282308 / Oae @282312  MCP 命令前缀与判定(与 placeholders.tsx:3420/3608
 *                       私有副本重复,集成时去重)
 *   hj  @190738-190745  纯 Escape 键判定(私有副本;与 Popover 等各自持有,
 *                       集成时去重)
 *   L0  @190692-190697  可键入元素判定(input/textarea/contentEditable;
 *                       与 ToolRenderersWeb.tsx:196 私有副本重复,集成时去重)
 *
 * 依赖映射(hooks,原 146-185 行 react 内部别名区):
 *   Vt @146 = forwardRef;ut @151 = useCallback;Z @160 = useEffect;
 *   ni @171 = useLayoutEffect;At @173 = useMemo;G @178 = useRef;B @181 = useState;
 *   Fg @184 = useSyncExternalStore(AMt 内 Fg(S, C) @292115,订阅 commandRegistry 版本);
 *   Dt = useSignals(../../store,原 @preact/signals 等价);k/m = jsx 工厂
 *   (react-jsx automatic runtime,与原版两参 createElement 等价)。
 *
 * 挂载点 @297121 m(AMt, { isOpen, onClose, onCommandSelect, commandRegistry,
 *   session, filterText, suppressFilter, hasSlashQuery, onActiveOptionChange,
 *   onEnterWithoutRow, typingTarget }) —— props 名逐字保留。
 *
 * 不确定点(如实标注,不发明):
 *   1. 原版 bundle 内联了 Fuse 7.0.0(Y5 @291852 起,Y5.version="7.0.0" @292014)。
 *      整库 >700 行,不属于业务语义,本文件改用工程既有依赖 fuse.js@7.5.0
 *      (package.json:732 "^7.5.0",node_modules 实装 7.5.0)——同一库同大版本,
 *      ONn 用到的选项(includeScore/threshold/location/distance/keys 权重)与
 *      点路径 key("cmd.label")在两版 API 完全一致;评分细节可能随版本微调,
 *      见 test 中对 ONn 排序拓扑(精确→前缀→Fuse 分)的钉死而非分数本身。
 *   2. AMtCommand 字段(labelSuffix/origin/lockedReason/notice/aliases/
 *      sortPriority/filterOnly/trailingComponent)为转写推断:原版无类型,依据
 *      nU(292045-292091)、ONn/PNn(292395-292433)与 q6e.getCommandsBySection
 *      (253190-253196)函数体内全部读取点。
 *   3. onCommandSelect 第二参在原版调用点恒为 boolean(U(mt, De.key === "Tab")
 *      / U(Ot, !1));挂载方 Ds(He, $t: boolean) 同形。
 *   4. "v" + "2.1.317" 为原版字面量(children: ["v", "2.1.317"] @292375),按字面保留。
 */

import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import Fuse from "fuse.js";
import { keybindingDialog as El } from "../../styles";
import { useSignals as Dt } from "../../store";

/* ════════════════════════════════════════════════════════════════════
 * 类型(宽松 interface,TODO: 按真实 wire 类型继续收窄)
 * ════════════════════════════════════════════════════════════════════ */

/** 命令记录(原 q6e sections 内条目;字段机器提取自 nU/ONn/PNn/getCommandsBySection 读取点) */
export interface AMtCommand {
  id: string;
  label: string;
  /** nU: children: [t.label, t.labelSuffix](292066) */
  labelSuffix?: ReactNode;
  /** nU title(292073)/ONn 搜索键 weight 0.5 */
  description?: string;
  /** nU origin 行(292069) */
  origin?: string;
  /** nU aria-disabled + 锁定原因行(292063/292072) */
  lockedReason?: string;
  /** nU "⚠ " 提示行(292076) */
  notice?: string;
  /** ONn 搜索键 weight 2 / PNn 精确匹配候选 */
  aliases?: string[];
  /** ONn 排序键(292424/292435) */
  sortPriority?: number;
  /** 仅 getCommandsBySection(q6e @253190)按 hasQuery 过滤时读取;AMt 本体不读 */
  filterOnly?: boolean;
  /** nU 行尾插槽(292086) */
  trailingComponent?: ReactNode;
}

/** 命令注册表子形状(原 q6e @253086,AMt 只用这三个成员) */
export interface AMtCommandRegistry {
  /** q6e.version @253089;notify() 自增 */
  version: number;
  /** q6e.subscribe @253090-253092;返回解绑函数 */
  subscribe(listener: () => void): () => void;
  /** q6e.getCommandsBySection @253190-253197(hasQuery=true 时不过滤 filterOnly) */
  getCommandsBySection(hasQuery?: boolean): Record<string, AMtCommand[]>;
}

/** session 子形状(AMt 用到的三个成员;签名取自原 @198105 openFeedbackDialog) */
export interface AMtSession {
  logEvent(name: string, data?: Record<string, unknown>): void;
  productFeedbackDisabled: { value: boolean };
  openFeedbackDialog(
    source: string,
    opts?: { report?: string; onSent?: () => void },
  ): void;
}

/** AMt 的 11 个 props(@297121 挂载点逐字) */
export interface AMtProps {
  isOpen: boolean;
  onClose: () => void;
  /** (命令, 是否 Tab 触发);挂载方 Ds(He, $t: boolean) 同形 */
  onCommandSelect: (command: AMtCommand, viaTab: boolean) => void;
  commandRegistry: AMtCommandRegistry;
  session: AMtSession;
  /** suppress 模式下外部受控过滤文本;undefined 时打开菜单重置内部过滤 */
  filterText?: string;
  /** composer 内嵌模式(无过滤输入,document 级键盘代理) */
  suppressFilter?: boolean;
  hasSlashQuery?: boolean;
  /** aria-activedescendant 上报(undefined = 无活动行) */
  onActiveOptionChange?: (activeDescendant: string | undefined) => void;
  /** suppress 模式下 Enter 无活动行(编辑器获得事件) */
  onEnterWithoutRow?: (event: KeyboardEvent) => void;
  /** composer 输入容器(键盘代理仅在其内部生效) */
  typingTarget?: Node | null;
}

/** nU(CommandRow)props */
export interface CommandRowProps {
  command: AMtCommand;
  active: boolean;
  onMouseMove: () => void;
  onClick: () => void;
  /** undefined 时不带 option 语义(非 listbox 用途) */
  option?: { id: string; selected: boolean };
}

/* ════════════════════════════════════════════════════════════════════
 * 共享小工具(私有副本,与其他文件可能重复,集成时去重)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 L0 @190692-190697 —— 可键入元素判定(与 ToolRenderersWeb.tsx:196 私有副本重复) */
function L0(target: HTMLElement | null): boolean {
  if (!target) return false;
  if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return true;
  return target.isContentEditable === true;
}

/** 原 hj @190738-190745 —— 纯 Escape 键判定(无修饰键/非长按/非输入法) */
function hj(e: KeyboardEvent): boolean {
  if (e.key !== "Escape" || e.defaultPrevented) return false;
  if (e.repeat) return false;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
  return !e.isComposing && e.keyCode !== 229;
}

/* ════════════════════════════════════════════════════════════════════
 * id 常量与生成(@292035-292044)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 J7 @292035 */
export const J7 = "command-menu-list";
/** 原 LMt @292036-292038 */
export function LMt(queryKey: string, index: number): string {
  return `${J7}-option-${queryKey}-${index}`;
}
/** 原 TMt @292039 */
export const TMt = `${J7}-empty`;
/** 原 ANn @292040-292044 —— "_"→"__"、"空格"→"_32." 形式的 query 转义 */
export function ANn(query: string): string {
  return query.replace(/[_\s]/g, (ch) =>
    ch === "_" ? "__" : `_${ch.charCodeAt(0)}.`,
  );
}

/* ════════════════════════════════════════════════════════════════════
 * nU @292045-292091 —— 命令行(Vt=forwardRef;export 供集成去重)
 * ════════════════════════════════════════════════════════════════════ */

export const CommandRow = forwardRef<HTMLDivElement, CommandRowProps>(
  function CommandRow(
    { command, active, onMouseMove, onClick, option },
    ref,
  ) {
    const className = `${El.commandItem} ${active ? El.activeCommandItem : ""}`;
    return (
      <div
        ref={ref}
        id={option?.id}
        role={option ? "option" : undefined}
        aria-selected={option ? option.selected : undefined}
        aria-disabled={
          option && command.lockedReason !== undefined ? true : undefined
        }
        className={className}
        onMouseMove={onMouseMove}
        onClick={onClick}
        title={command.lockedReason !== undefined ? undefined : command.description}
      >
        <div className={El.commandContent}>
          <span className={El.commandLabel}>
            {command.label}
            {command.labelSuffix}
          </span>
          {command.origin !== undefined ? (
            <div className={`${El.commandDescription} ${El.commandOrigin}`}>
              {command.origin}
            </div>
          ) : null}
          {command.lockedReason !== undefined ? (
            <div className={El.commandDescription}>{command.lockedReason}</div>
          ) : null}
          {command.notice !== undefined ? (
            <div className={El.commandNotice}>
              {"⚠"}{" "}
              {command.notice}
            </div>
          ) : null}
        </div>
        {command.trailingComponent}
      </div>
    );
  },
);
/** 原 nU(与 CommandRow 同一对象;压缩名别名,集成去重用) */
export const nU = CommandRow;

/* ════════════════════════════════════════════════════════════════════
 * 分组/匹配助手(@292384-292446 + 292007-292013 + 282308/282312)
 * ════════════════════════════════════════════════════════════════════ */

/** 原 RMt @292384-292386 —— mousedown 阻止默认(否则 input 失焦) */
export function RMt(e: ReactMouseEvent): void {
  if (document.hasFocus()) e.preventDefault();
}

/** 原 DNn @292387 */
const DNn = new Set(["Slash Commands"]);

/** 原 NNn @292388-292393 —— 无 query 时隐藏 "Slash Commands" 分组 */
export function NNn(
  sections: Record<string, AMtCommand[]>,
  hideSlashCommands: boolean,
  lowerFilter: string,
): Record<string, AMtCommand[]> {
  if (hideSlashCommands || lowerFilter.startsWith("/")) return sections;
  const filtered: Record<string, AMtCommand[]> = {};
  for (const [section, cmds] of Object.entries(sections))
    if (!DNn.has(section)) filtered[section] = cmds;
  return filtered;
}

/** 原 MNn @292394 */
const MNn = /[:_\s-]+/g;
/** 原 EMt @292006(IMt 默认分隔符) */
const EMt = /[:_-]/g;

/** 原 IMt @292007-292014 —— 分隔符归一化后的逐段前缀精确匹配 */
export function IMt(
  query: string,
  candidates: string[],
  separator: RegExp = EMt,
): boolean {
  const flat = query.toLowerCase().trim().split(separator).join("");
  if (flat === "") return false;
  return candidates.some((candidate) => {
    const parts = candidate.toLowerCase().split(separator).filter(Boolean);
    return parts.some((_, i) =>
      parts.slice(i).join("").startsWith(flat),
    );
  });
}

/** 原 PNn @292395-292398 —— suppress 模式下 query 是否精确命中命令 */
export function PNn(query: string, cmd: AMtCommand): boolean {
  const label = cmd.label.startsWith("/") ? cmd.label.slice(1) : cmd.label;
  return IMt(query, [label, ...(cmd.aliases ?? [])], MNn);
}

/**
 * 原 ONn @292399-292433 —— 有 query 时的全局 Fuse 搜索分组。
 * 原版用 bundle 内联的 Fuse 7.0.0(Y5);此处用工程依赖 fuse.js@7.5.0,
 * 选项/点路径 key 语义一致(见文件头不确定点 1)。
 */
export function ONn(
  sections: Record<string, AMtCommand[]>,
  query: string,
): Record<string, AMtCommand[]> {
  const records = Object.entries(sections).flatMap(([section, cmds]) =>
    cmds.map((cmd) => ({ cmd, section })),
  );
  const hits = new Fuse(records, {
    includeScore: true,
    threshold: 0.3,
    location: 0,
    distance: 100,
    keys: [
      { name: "cmd.label", weight: 3 },
      { name: "cmd.aliases", weight: 2 },
      { name: "cmd.id", weight: 2 },
      { name: "cmd.description", weight: 0.5 },
    ],
  }).search(query);

  const stripSlash = (label: string) =>
    label.startsWith("/") ? label.slice(1) : label;
  const aliasMatch = (cmd: AMtCommand, pred: (alias: string) => boolean) =>
    cmd.aliases?.some((alias) => pred(alias.toLowerCase())) ?? false;
  const tierOf = (cmd: AMtCommand): number => {
    const label = stripSlash(cmd.label.toLowerCase());
    if (label === query || aliasMatch(cmd, (a) => a === query)) return 0;
    if (label.startsWith(query) || aliasMatch(cmd, (a) => a.startsWith(query)))
      return 1;
    return 2;
  };

  const tiers = new Map<AMtCommand, number>();
  for (const { item } of hits) tiers.set(item.cmd, tierOf(item.cmd));
  const ranked = hits.sort((a, b) => {
    const tierDiff = tiers.get(a.item.cmd)! - tiers.get(b.item.cmd)!;
    if (tierDiff !== 0) return tierDiff;
    const prioDiff =
      (a.item.cmd.sortPriority !== undefined ? 1 : 0) -
      (b.item.cmd.sortPriority !== undefined ? 1 : 0);
    if (prioDiff !== 0) return prioDiff;
    return (a.score ?? 0) - (b.score ?? 0);
  });

  const grouped: Record<string, AMtCommand[]> = {};
  for (const { item } of ranked) {
    if (!grouped[item.section]) grouped[item.section] = [];
    grouped[item.section].push(item.cmd);
  }
  for (const cmds of Object.values(grouped))
    cmds.sort((a, b) => {
      const tierDiff = tiers.get(a)! - tiers.get(b)!;
      if (tierDiff !== 0) return tierDiff;
      return (b.sortPriority ?? 0) - (a.sortPriority ?? 0);
    });
  return grouped;
}

/** 原 eTe @282308(与 placeholders.tsx:3420 私有副本重复,集成时去重) */
export const eTe = "mcp-server-";
/** 原 Oae @282312 —— 是否为 MCP server 命令(Tab 补全不插文本) */
export function Oae(cmd: AMtCommand): boolean {
  return cmd.id.startsWith(eTe);
}

/* ════════════════════════════════════════════════════════════════════
 * AMt @292092-292383 —— 命令菜单弹层(锚点本体)
 * ════════════════════════════════════════════════════════════════════ */

/** AMt 键盘事件的两种来源:input 的 React 合成事件 / document 级原生事件 */
type MenuKeyDownEvent = ReactKeyboardEvent<HTMLInputElement> | KeyboardEvent;

export function AMt({
  isOpen,
  onClose,
  onCommandSelect,
  commandRegistry,
  session,
  filterText,
  suppressFilter = false,
  hasSlashQuery = false,
  onActiveOptionChange,
  onEnterWithoutRow,
  typingTarget,
}: AMtProps) {
  Dt(); // 原 Dt() —— 信号自动订阅
  const [internalFilter, setInternalFilter] = useState(""); // 原 u,h @292102
  const [highlight, setHighlight] = useState<{
    id: string;
    query: string;
  } | null>(null); // 原 p,f @292103
  const [scrollTargetId, setScrollTargetId] = useState<string | null>(null); // 原 g,y @292104
  const inputRef = useRef<HTMLInputElement | null>(null); // 原 b @292105
  const popupRef = useRef<HTMLDivElement | null>(null); // 原 _ @292106
  const activeRowRef = useRef<HTMLDivElement | null>(null); // 原 x @292107
  const escapeEventRef = useRef<KeyboardEvent | null>(null); // 原 w @292108
  const getSnapshot = useCallback(() => commandRegistry.version, [commandRegistry]); // 原 C @292109
  const subscribe = useCallback(
    (listener: () => void) => commandRegistry.subscribe(listener),
    [commandRegistry],
  ); // 原 S @292110
  // SSR（renderToStaticMarkup 门）需第三参：快照为纯 version 数字，服务端/客户端同值
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot); // 原 Fg(S, C) @292115

  const effectiveFilter = !suppressFilter ? internalFilter || "" : filterText || ""; // 原 E @292116
  const lowerFilter = effectiveFilter.toLowerCase(); // 原 I @292117
  const query = lowerFilter.startsWith("/") ? lowerFilter.slice(1) : lowerFilter; // 原 L @292118
  const hasQuery = query.length > 0; // 原 R @292119
  const sections = commandRegistry.getCommandsBySection(hasQuery); // 原 D @292120
  const grouped = useMemo(() => {
    if (!hasQuery) return NNn(sections, suppressFilter || hasSlashQuery, lowerFilter);
    return ONn(sections, query);
  }, [hasQuery, query, lowerFilter, sections, suppressFilter, hasSlashQuery]); // 原 V @292121-292125
  const flatCommands = Object.values(grouped).flat(); // 原 q @292126
  const firstCommand = flatCommands[0]; // 原 F @292127
  const suppressExactId =
    suppressFilter && hasQuery && firstCommand && PNn(query, firstCommand)
      ? firstCommand.id
      : null; // 原 z @292128
  const rememberedId =
    highlight !== null &&
    (!suppressFilter || highlight.query === query) &&
    flatCommands.some((cmd) => cmd.id === highlight.id)
      ? highlight.id
      : null; // 原 oe @292129-292131
  const activeId = rememberedId ?? suppressExactId; // 原 te @292132
  const activeIndex = flatCommands.findIndex((cmd) => cmd.id === activeId); // 原 pe @292133
  const queryKey = ANn(query); // 原 X @292134
  const isEmpty = Object.keys(grouped).length === 0; // 原 O @292135
  const ariaActiveDescendant = !isOpen
    ? undefined
    : isEmpty
      ? TMt
      : activeIndex >= 0
        ? LMt(queryKey, activeIndex)
        : undefined; // 原 Q @292136

  useEffect(() => {
    onActiveOptionChange?.(ariaActiveDescendant);
  }, [ariaActiveDescendant, onActiveOptionChange]); // 原 @292137-292139
  useEffect(
    () => () => onActiveOptionChange?.(undefined),
    [onActiveOptionChange],
  ); // 原 @292140

  useEffect(() => {
    if (isOpen) {
      if (!suppressFilter && inputRef.current) inputRef.current.focus();
      setHighlight(null);
      if (filterText === undefined) setInternalFilter("");
    }
  }, [isOpen, suppressFilter, filterText]); // 原 @292141-292149

  const firstCommandId = firstCommand?.id; // 原 de @292150
  useEffect(() => {
    if (!suppressFilter && hasQuery && rememberedId === null)
      setHighlight(firstCommandId === undefined ? null : { id: firstCommandId, query });
  }, [suppressFilter, hasQuery, rememberedId, firstCommandId, query]); // 原 @292151-292153
  useEffect(() => {
    if (!hasQuery) setHighlight(null);
  }, [hasQuery]); // 原 @292154-292156

  const handleSelect = useCallback(
    (cmd: AMtCommand, viaTab: boolean) => {
      if (
        (Object.entries(grouped).find(([, cmds]) =>
          cmds.some((c) => c.id === cmd.id),
        )?.[0] ?? "") === "Customize"
      )
        session.logEvent("command_menu_customize_selected", {
          [cmd.id.replace(/-/g, "_")]: true,
        });
      onCommandSelect(cmd, viaTab);
    },
    [grouped, session, onCommandSelect],
  ); // 原 U @292157-292169

  const handleKeyDown = useCallback(
    (e: MenuKeyDownEvent, rawEvent?: KeyboardEvent) => {
      if (e.key === "Escape") {
        // document 捕获阶段已处理过的 Escape(w.current)不再重复关闭
        if (("nativeEvent" in e ? e.nativeEvent : e) !== escapeEventRef.current) {
          e.preventDefault();
          onClose();
        }
        return;
      }
      if (
        rawEvent !== undefined &&
        typingTarget !== undefined &&
        !(
          rawEvent.target instanceof Node &&
          typingTarget?.contains(rawEvent.target)
        )
      )
        return;
      if (e.key === "ArrowDown" && flatCommands.length > 0) {
        e.preventDefault();
        const currentIndex = flatCommands.findIndex((cmd) => cmd.id === activeId);
        const nextIndex =
          currentIndex < flatCommands.length - 1 ? currentIndex + 1 : 0;
        const nextId = flatCommands[nextIndex]?.id || null;
        setHighlight(nextId === null ? null : { id: nextId, query });
        setScrollTargetId(nextId);
        return;
      }
      if (e.key === "ArrowUp" && flatCommands.length > 0) {
        e.preventDefault();
        const currentIndex = flatCommands.findIndex((cmd) => cmd.id === activeId);
        const prevIndex =
          currentIndex > 0 ? currentIndex - 1 : flatCommands.length - 1;
        const prevId = flatCommands[prevIndex]?.id || null;
        setHighlight(prevId === null ? null : { id: prevId, query });
        setScrollTargetId(prevId);
        return;
      }
      if ((e.key === "Tab" || e.key === "Enter") && !e.shiftKey) {
        if ("isComposing" in e && e.isComposing) return;
        const active = flatCommands.find((cmd) => cmd.id === activeId);
        const noRow = active === undefined && suppressFilter && hasQuery;
        if (
          e.key === "Enter" &&
          noRow &&
          onEnterWithoutRow !== undefined &&
          rawEvent !== undefined &&
          typingTarget != null
        ) {
          onEnterWithoutRow(rawEvent);
          return;
        }
        const selected =
          active ??
          (e.key === "Tab" && noRow && firstCommand?.label.startsWith("/") && !Oae(firstCommand)
            ? firstCommand
            : undefined);
        e.preventDefault();
        if (selected) {
          setInternalFilter("");
          handleSelect(selected, e.key === "Tab");
        }
        return;
      }
    },
    [activeId, flatCommands, firstCommand, query, hasQuery, suppressFilter, handleSelect, onClose, onEnterWithoutRow, typingTarget],
  ); // 原 We @292170-292213

  const handleKeyDownRef = useRef(handleKeyDown); // 原 Ue @292214
  useLayoutEffect(() => {
    handleKeyDownRef.current = handleKeyDown;
  }, [handleKeyDown]); // 原 ni @292215-292217

  useEffect(() => {
    if (scrollTargetId !== null && activeRowRef.current)
      activeRowRef.current.scrollIntoView({ behavior: "instant", block: "nearest" });
  }, [scrollTargetId]); // 原 @292218-292221

  function handleInputKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    // 原 Be @292222-292224
    if (["Escape", "ArrowDown", "ArrowUp", "Enter", "Tab"].includes(e.key))
      handleKeyDown(e);
  }

  useEffect(() => {
    if (!isOpen) return;
    if (suppressFilter) {
      const listener = (raw: KeyboardEvent) => handleKeyDownRef.current(raw, raw);
      document.addEventListener("keydown", listener);
      return () => {
        document.removeEventListener("keydown", listener);
      };
    }
  }, [isOpen, suppressFilter]); // 原 @292225-292236

  useEffect(() => {
    if (!isOpen) return;
    const listener = (raw: KeyboardEvent) => {
      if (
        !hj(raw) ||
        L0(raw.target instanceof HTMLElement ? raw.target : null) ||
        popupRef.current?.checkVisibility?.() === false
      )
        return;
      escapeEventRef.current = raw;
      raw.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", listener, true);
    return () => document.removeEventListener("keydown", listener, true);
  }, [isOpen, onClose]); // 原 @292237-292253

  if (!isOpen) return null; // 原 @292254

  return (
    <div
      ref={popupRef}
      className={El.menuPopup}
      onMouseDown={suppressFilter ? RMt : undefined}
    >
      {!suppressFilter && (
        <input
          ref={inputRef}
          type="text"
          value={effectiveFilter}
          onChange={(e) => setInternalFilter(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder="Filter actions…"
          className={rle.filterInput}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={true}
          aria-controls={J7}
          aria-activedescendant={ariaActiveDescendant}
        />
      )}
      {suppressFilter && <div style={{ height: 4 }} />}
      <div className={El.commandList}>
        <div
          role="listbox"
          id={J7}
          aria-label="Actions"
          className={El.listbox}
          onMouseDown={RMt}
        >
          {isEmpty ? (
            <div
              className={El.emptyState}
              role="option"
              id={TMt}
              aria-disabled="true"
              aria-selected={false}
            >
              No matching commands
            </div>
          ) : (
            Object.entries(grouped).map(([section, cmds], sectionIndex, allEntries) => {
              const headerId = `${J7}-section-${sectionIndex}`;
              const rowOffset = allEntries
                .slice(0, sectionIndex)
                .reduce((sum, [, entries]) => sum + entries.length, 0);
              return (
                <div key={section} role="group" aria-labelledby={headerId}>
                  {sectionIndex > 0 && (
                    <div className={El.sectionDivider} aria-hidden="true" />
                  )}
                  <div className={El.sectionHeader} id={headerId} role="presentation">
                    {section}
                  </div>
                  {cmds.map((cmd, cmdIndex) => {
                    const rowIndex = rowOffset + cmdIndex;
                    return (
                      <CommandRow
                        key={cmd.id}
                        ref={cmd.id === activeId ? activeRowRef : null}
                        command={cmd}
                        active={cmd.id === activeId}
                        option={{
                          id: LMt(queryKey, rowIndex),
                          selected: cmd.id === activeId,
                        }}
                        onMouseMove={() => {
                          setHighlight((prev) =>
                            prev?.id === cmd.id && prev.query === query
                              ? prev
                              : { id: cmd.id, query },
                          );
                          setScrollTargetId(null);
                        }}
                        onClick={() => {
                          setInternalFilter("");
                          handleSelect(cmd, false);
                        }}
                      />
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
        {!hasQuery && (
          <div className={El.versionRow}>
            {!session.productFeedbackDisabled.value && (
              <button
                className={El.reportProblemButton}
                onClick={() => {
                  session.openFeedbackDialog("command_menu");
                  onClose();
                }}
              >
                Report a problem
              </button>
            )}
            <span className={El.versionText}>
              {"v"}
              {"2.1.317"}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* 原 rle @292034 —— 过滤输入框样式(90gk3A 族,与 ../SmallComponents 的
 * styles90gk3A、recovered/SessionsDialog.tsx 的 filterInputStyles 重复;
 * 集成时统一去重。定义放文件尾部以贴近原 var 链顺序 El→rle→J7…) */
const rle = { filterInput: "filterInput_90gk3A" } as const;
