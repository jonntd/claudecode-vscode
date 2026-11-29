/**
 * 分组规范化(zod 校验 + 组 id/成员去重 + 上限)—— 原 NHe @185825-185828
 * (restored/webview/index.pretty.js,行号即锚点)。
 *
 * 语义(逐字对齐原版):
 *   - normalizeGroups(原 NHe):用 o$t schema safeParse 整个输入;输入不是数组
 *     或校验失败 → []。
 *   - sessionGroupsSchema(原 o$t @185824):z.lazy(z.array(z.unknown()).transform(i$t)),
 *     数组逐项交给规范化核心。
 *   - normalizeGroupEntries(原 i$t @185803-185823)核心规则:
 *       · 组数上限 AHe=100:已收满 100 组立即 break(发生在解析下一项之前);
 *       · 每项先过 sessionGroupSchema(原 n$t):
 *           - id:groupIdSchema(原 DHe)= z.string().min(1).refine(≤200 个
 *             UTF-16 code unit),超限文案原样钉死 "at most 200 UTF-16 code units";
 *           - name:trim → truncateGroupName(原 Mhe,按 code point 截前 100 个)
 *             → pipe(z.string().min(1));trim 后为空的组整组丢弃;
 *           - collapsed:z.boolean().catch(false) —— 仅非布尔才兜底 false,
 *             true 原样直通;
 *           - sessionIds:z.array(z.unknown()).default([]).catch([]) —— 缺失或
 *             非数组 → [](null 走 catch 而非 default,结果同为 []);
 *       · 组 id 去重:同 id 只收第一组(仅统计成功解析并入组的 id,某项解析
 *         失败不会占用它的 id);
 *       · 成员逐个再过 groupIdSchema,非字符串/空串/超长被剔除;全局成员
 *         去重上限 Nhe=1000:到量后后续组的成员一律为空(组本身在 100 组
 *         上限内仍会被收,只是 sessionIds 为空数组);
 *       · z.object 默认剥离未知键(打包内即 zod 默认行为)。
 *   - 唯一调用点(原 200523):updateSessionGroups 里对持久化前的 payload
 *     做规范化,再把结果交给连接层 updateSessionGroups。
 *
 * 依赖映射(压缩名 → 语义;打包内自带 zod v4 的最小实现,此处按既有
 * engineTree.ts 的做法直接 import 真实 zod 包,不重复转写库本体):
 *   BC @185738 → z.lazy;vo @185152 → z.string(类 iVt @185066 = ZodString);
 *   Oy @185320 → z.boolean(IVt @185315 = ZodBoolean);Pk @185328 → z.unknown
 *   (rze @183763 → new ZodUnknown);Tm @185366 → z.array;vs @185423 → z.object。
 *   原 n$t()/DHe() 每次调用新建 lazy 实例,这里用单例 z.lazy —— 其 getter
 *   仍是每次 parse 才求值、每次重建内层 schema,行为一致。
 *
 * 顺带导出:truncateGroupName(原 Mhe)另被建组(原 I$,Mhe 用点 @185847)与
 * 重命名(原 MHe,@185854)使用;AHe/Nhe 上限也被它们引用,一并导出复用。
 */

import { z } from "zod";

/** 会话分组(normalizeGroupEntries 产出对象的形状) */
export interface SessionGroup {
  id: string;
  name: string;
  collapsed: boolean;
  sessionIds: string[];
}

/** 原 t$t @185768 —— 组名截断上限(按 code point 数,truncateGroupName 用) */
export const MAX_GROUP_NAME_LENGTH = 100;
/** 原 AHe @185769 —— 分组数上限(normalizeGroupEntries/建组用) */
export const MAX_SESSION_GROUPS = 100;
/** 原 LHe @185770 —— 组 id 的 UTF-16 code unit 上限(groupIdSchema refine 用) */
export const MAX_GROUP_ID_LENGTH = 200;
/** 原 Nhe @185772 —— 全局成员去重上限(normalizeGroupEntries/建组用) */
export const MAX_GROUP_SESSION_IDS = 1000;

/** 原 Mhe @185773-185775 —— 组名截断:[...text] 按 code point 切前 100 个再拼回 */
export function truncateGroupName(text: string): string {
  return [...text].slice(0, MAX_GROUP_NAME_LENGTH).join("");
}

/** 原 DHe @185784-185790 —— 组 id schema:≥1 字符且 ≤200 个 UTF-16 code unit */
export const groupIdSchema = z.lazy(() =>
  z
    .string()
    .min(1)
    .refine((e) => e.length <= MAX_GROUP_ID_LENGTH, {
      message: `at most ${MAX_GROUP_ID_LENGTH} UTF-16 code units`,
    }),
);

/** 原 n$t @185791-185802 —— 单个分组 schema(z.lazy 包装的 z.object) */
export const sessionGroupSchema = z.lazy(() =>
  z.object({
    id: groupIdSchema,
    name: z
      .string()
      .transform((e) => truncateGroupName(e.trim()))
      .pipe(z.string().min(1)),
    collapsed: z.boolean().catch(false),
    sessionIds: z.array(z.unknown()).default(() => []).catch(() => []),
  }),
);

/** 原 i$t @185803-185823 —— 规范化核心:过滤非法项 + 组 id/成员去重 + 双上限 */
export function normalizeGroupEntries(entries: readonly unknown[]): SessionGroup[] {
  const groups: SessionGroup[] = [];
  const seenGroupIds = new Set<string>();
  const seenSessionIds = new Set<string>();
  const groupParse = sessionGroupSchema;
  const idParse = groupIdSchema;
  for (const entry of entries) {
    if (groups.length >= MAX_SESSION_GROUPS) break;
    const parsed = groupParse.safeParse(entry);
    if (!parsed.success || seenGroupIds.has(parsed.data.id)) continue;
    const { id, name, collapsed, sessionIds } = parsed.data;
    const memberIds: string[] = [];
    for (const memberId of sessionIds) {
      if (seenSessionIds.size >= MAX_GROUP_SESSION_IDS) break;
      const checked = idParse.safeParse(memberId);
      if (checked.success && !seenSessionIds.has(checked.data)) {
        seenSessionIds.add(checked.data);
        memberIds.push(checked.data);
      }
    }
    seenGroupIds.add(id);
    groups.push({ id, name, collapsed, sessionIds: memberIds });
  }
  return groups;
}

/** 原 o$t @185824 —— 整体数组 schema:z.lazy(z.array(z.unknown()).transform(i$t)) */
export const sessionGroupsSchema = z.lazy(() =>
  z.array(z.unknown()).transform(normalizeGroupEntries),
);

/** 原 NHe @185825-185828 —— normalizeGroups:输入非数组或校验失败一律 [] */
export function normalizeGroups(input: unknown): SessionGroup[] {
  const parsed = sessionGroupsSchema.safeParse(input);
  return parsed.success ? parsed.data : [];
}
