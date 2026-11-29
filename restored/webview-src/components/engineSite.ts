/**
 * 程序化界面站点 hook（原 webview/index.js 的 `pf` @5384627）
 *
 * 每个「引擎站点」（UserMessage / AssistantMessage / ToolResult / ToolGroup /
 * CommandOutput / AbovePrompt / Pane / AskUserQuestion / Spinner）都调一次：
 *  1. 把站点的 `props` 序列化成 `askedKey`，只有它变了才重新向引擎要渲染；
 *  2. 请求经 `store.render` 排队（面板直连、行级按距离并发），回来时校验
 *     「我还在不在」——不在就整段丢弃，防止快速滚动时旧树盖掉新树；
 *  3. 结果树过净化/预算（`parseEngineTree`），再用 `mergeTrees` 和上一棵树合并
 *     ——同构节点保留旧引用，React 不会把已聚焦/已展开的 DOM 打散；
 *  4. 组装交互回调（press/input/select/openUrl + owner），输入框用它上报
 *     「第几次编辑、引擎答到哪一次」，避免插件重绘盖掉用户正在打的字。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  EMPTY_RENDER_STATE,
  ENGINE_TREE_BUDGET,
  deepEqual,
  isEngineTree,
  mergeTrees,
  parseEngineTree,
  type EnginePress,
  type EngineRenderState,
  type EngineTreeNode,
} from "../engineTree";

/** 原 EnginePress 的载荷：press 之外可以带节点内的 key 与（Markdown 链接的）href */
export type SitePress = EnginePress & { key?: string; href?: string };

export interface SiteHandlers {
  onPress: (press: SitePress) => void;
  onInput: (press: SitePress, kind: "change" | "submit", value: string) => Promise<unknown>;
  inputsAnswered: () => { now: number; whenAsked: number };
  onSelect: (press: SitePress, value: string) => void;
  onOpenUrl: (url: string) => void;
  owner: string;
}

export interface EngineAnswer {
  asked: { text?: string; [k: string]: unknown };
  props: Record<string, unknown>;
  tree: EngineTreeNode | null;
  drawnBy: string[] | undefined;
}

/** 引擎渲染应答（宿主 `engine_ui_render` 的 response） */
interface SiteResponse {
  hooked?: boolean;
  tree?: unknown;
  props?: Record<string, unknown>;
  drawnBy?: string[];
}

/** 站点 hook 需要的 store 能力（EngineSurfaceManager 的子集） */
export interface EngineSiteStore {
  available: { value: boolean };
  lastMeasuredViewport?: { columns: number; rows: number; isFullscreen?: boolean };
  epochFor: (component: string, instanceId: string) => string;
  render: (
    request: {
      component: string;
      instanceId: string;
      props: unknown;
      viewport: { columns: number; rows: number; isFullscreen?: boolean };
    },
    isStillWanted: () => boolean,
    distance?: () => number,
  ) => Promise<SiteResponse | undefined>;
  isUnhooked: (component: string) => boolean;
  noteShown: (site: string) => void;
  press: (target: { component: string; instanceId: string }, press: SitePress) => void;
  input: (
    target: { component: string; instanceId: string },
    field: SitePress,
    kind: string,
    value: string,
  ) => Promise<boolean>;
  select: (target: { component: string; instanceId: string }, field: SitePress, value: string) => void;
}

export interface EngineSiteResult {
  tree: EngineTreeNode | null;
  props: Record<string, unknown> | undefined;
  drawnBy: string[] | undefined;
  handlers: SiteHandlers;
  answered: EngineAnswer | undefined;
}

/** SLe @5387xxx：绘制者名（没写绘制者就用站点自身作 owner） */
export function siteOwner(drawnBy: string[] | undefined, fallback: string): string {
  return drawnBy?.join("+") || fallback;
}

export function useEngineSite({
  store,
  component,
  instanceId,
  props,
  viewport,
  distance,
  onOpenUrl,
  owner = component,
}: {
  store: EngineSiteStore;
  component: string;
  instanceId: string;
  props: unknown;
  viewport?: { columns: number; rows: number; isFullscreen?: boolean } | undefined;
  distance?: (() => number) | undefined;
  onOpenUrl: (url: string) => void;
  owner?: string;
}): EngineSiteResult {
  const available = store.available.value;
  const epoch = store.epochFor(component, instanceId);
  const [state, setState] = useState<EngineRenderState>(EMPTY_RENDER_STATE);
  const shown = available ? state : EMPTY_RENDER_STATE;
  const flight = useRef({ isOut: false, isBehind: false });
  const inputClock = useRef({ now: 0, whenAsked: 0 });
  const [retick, setRetick] = useState(0);
  const askedKey = useMemo(() => JSON.stringify(props), [props]);
  const columns = viewport?.columns;
  const rows = viewport?.rows;
  const isFullscreen = viewport?.isFullscreen;
  const hasViewport = columns !== undefined && rows !== undefined;

  useEffect(
    () => () => {
      flight.current = { isOut: false, isBehind: false };
    },
    [store, component, instanceId, available, hasViewport],
  );

  useEffect(() => {
    if (!available || columns === undefined || rows === undefined) {
      setState(EMPTY_RENDER_STATE);
      return;
    }
    const ticket = flight.current;
    if (ticket.isOut) {
      ticket.isBehind = true;
      return;
    }
    ticket.isOut = true;
    const askedAt = inputClock.current.now;
    const askedProps = JSON.parse(askedKey) as unknown;
    void store
      .render(
        {
          component,
          instanceId,
          props: askedProps,
          viewport: { columns, rows, ...(isFullscreen !== undefined && { isFullscreen }) },
        },
        () => ticket === flight.current,
        distance,
      )
      .then((response) => {
        if (ticket !== flight.current) return;
        ticket.isOut = false;
        if (ticket.isBehind) {
          ticket.isBehind = false;
          setRetick((tick) => tick + 1);
        }
        // 引擎没应答又不是「明确不挂钩」——留着上一棵树，别闪
        if (response === undefined && !store.isUnhooked(component)) return;
        const parsed =
          response === undefined || !response.hooked
            ? null
            : parseEngineTree(
                response.tree,
                component === "Pane" ? ENGINE_TREE_BUDGET.paneNodes : ENGINE_TREE_BUDGET.nodes,
              );
        const nextTree = isEngineTree(parsed) ? null : parsed;
        if (nextTree !== null) store.noteShown(component);
        inputClock.current.whenAsked = askedAt;
        setState((previous) => {
          const candidate: EngineRenderState = {
            tree: nextTree === null ? null : mergeTrees(previous.tree, nextTree),
            props: response?.hooked === true ? response.props : undefined,
            drawnBy: deepEqual(response?.drawnBy, previous.drawnBy) ? previous.drawnBy : response?.drawnBy,
            askedKey,
            asked: askedProps,
          };
          return candidate.tree === previous.tree &&
            candidate.askedKey === previous.askedKey &&
            candidate.drawnBy === previous.drawnBy &&
            deepEqual(candidate.props, previous.props)
            ? previous
            : candidate;
        });
      });
  }, [store, component, instanceId, askedKey, columns, rows, isFullscreen, available, epoch, retick, distance]);

  const ownerName = siteOwner(shown.drawnBy, owner);
  const handlers = useMemo<SiteHandlers>(() => {
    const target = { component, instanceId };
    return {
      onPress: (press) => store.press(target, press),
      onInput: (press, kind, value) =>
        store.input(target, press, kind, value).then((accepted) => {
          inputClock.current.now += 1;
          return accepted;
        }),
      inputsAnswered: () => inputClock.current,
      onSelect: (press, value) => store.select(target, press, value),
      onOpenUrl,
      owner: ownerName,
    };
  }, [store, component, instanceId, onOpenUrl, ownerName]);

  const props_ =
    shown.askedKey === askedKey ? (shown.props as Record<string, unknown> | undefined) : undefined;
  const answered = useMemo<EngineAnswer | undefined>(
    () =>
      shown.props === undefined || shown.asked === undefined
        ? undefined
        : {
            asked: shown.asked as EngineAnswer["asked"],
            props: shown.props as Record<string, unknown>,
            tree: shown.tree,
            drawnBy: shown.drawnBy,
          },
    [shown],
  );

  return { tree: shown.tree, props: props_, drawnBy: shown.drawnBy, handlers, answered };
}

/** 站点的距离函数工厂（原 TW：元素到视口中心的像素距离，行级排队按它排序） */
export function useSiteDistance(ref: { current: HTMLElement | null }): () => number {
  return useCallback(() => {
    const el = ref.current;
    if (el === null) return 0;
    const box = el.getBoundingClientRect();
    const view = el.ownerDocument.defaultView;
    const height = view?.innerHeight ?? 0;
    return Math.abs(box.top + box.height / 2 - height / 2);
  }, [ref]);
}
