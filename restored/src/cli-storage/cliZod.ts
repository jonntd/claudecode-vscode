/**
 * cliZod —— 内嵌 CLI 侧 zod 简写包装与懒 schema 注册表。
 *
 * 来源（bundle.pretty.js）：
 *   - `O`  @82546 → cliString()（上游 zod 的 ZodString 创建包装 rTn(BBe,·)）
 *   - `Dt` @82721 → cliUnknown()（ZodUnknown 包装 NTn(s0n,·)）
 *   - `Q`  @82814 → cliObject(shape, params)（new w1({type:"object", shape, ...rt(t)})）
 *   - `XBe`@83068 → LazySchemaRegistry（resetters/built/lazy/reset/releaseBuiltSince/builtCount）
 *   - `R0n`@83094 → cliLazySchemaRegistry（模块级单例）
 *   - `ce` @83095 → registerLazySchema（R0n.lazy(e)）
 *
 * 结构级 1:1：这些包装是内嵌 CLI zod 模块对上游 zod 的薄封装；本文件把它们映射到
 * `../vendor/zod`（同一上游库，`export =` 形态经默认导入），并在文件头保留原符号。
 */

// 运行时与 vendor/zod 镜像同一上游包；此处直接引 zod 以获得完整命名空间类型。
import { z } from "zod";

/** `Q`@82814：z.object(shape, params) */
export function cliObject<T extends z.ZodRawShape>(shape: T, params?: unknown): z.ZodObject<T> {
  return z.object(shape, params as never) as z.ZodObject<T>;
}

/** `O`@82546：z.string() */
export function cliString(): z.ZodString {
  return z.string();
}

/** `Dt`@82721：z.unknown()（ZodUnknown） */
export function cliUnknown(): z.ZodUnknown {
  return z.unknown();
}

/**
 * `XBe`@83068：懒 schema 注册表。
 * lazy(factory) 返回记忆化的 getter；reset() 让全部已建 schema 失效（测试/重载用）；
 * releaseBuiltSince(mark) 释放自标记以来构建的 schema。
 */
export class LazySchemaRegistry {
  private resetters: Array<() => void> = [];
  private built: Array<() => void> = [];

  lazy<T>(factory: () => T): () => T {
    let value: T | undefined;
    const invalidate = (): void => {
      value = undefined;
    };
    this.resetters.push(invalidate);
    return () => {
      if (value === undefined) {
        value = factory();
        this.built.push(invalidate);
      }
      return value;
    };
  }

  builtCount(): number {
    return this.built.length;
  }

  releaseBuiltSince(mark: number): void {
    for (const invalidate of this.built.splice(mark)) invalidate();
  }

  reset(): void {
    for (const resetter of this.resetters) resetter();
    this.built.length = 0;
  }
}

/** `R0n`@83094：模块级注册表单例 */
export const cliLazySchemaRegistry = new LazySchemaRegistry();

/** `ce`@83095：注册一个懒 schema */
export function registerLazySchema<T>(factory: () => T): () => T {
  return cliLazySchemaRegistry.lazy(factory);
}
