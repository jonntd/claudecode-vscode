/**
 * shims —— 环境类型补齐。
 *
 * @types/node 22 的 node:worker_threads 尚未导出 StructuredSerializeOptions
 * （它在更新版本的 node 类型里），而 cliSafeJson 的 postMessage 序列化
 * 选项与其同形——此处按 node:child_process 的同名字类型补齐。
 */
declare module "node:worker_threads" {
  interface StructuredSerializeOptions {
    transfer?: Array<import("node:worker_threads").MessagePort>;
  }
}
