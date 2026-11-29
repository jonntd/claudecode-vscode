/**
 * gh-bridge.ts —— 生产 bundle 的全局命名空间桥（必须最先被 main.tsx 导入）。
 *
 * 原 bundle 将 monaco 内嵌并暴露 gh 命名空间（Zc = gh.editor / lB = gh.Uri
 * @127118-127127）；还原代码多处使用 `declare function useSignals`（原版
 * @preact/signals 的 Dt 由 bundle 顶层提供）。这两个全局必须在任何组件模块
 * 求值前就位——本模块体即注入点（ESM 求值顺序：main.tsx 首位导入）。
 *
 * 测试环境不走本文件（test/setup.ts 提供同名垫片）。
 */

import * as monaco from "monaco-editor/editor/editor.api.js";
// basic-languages 全量 monarch 语法注册——editor.api 单独不含任何语法;
// 缺失时 colorize 无 tokenizer → markdown 代码块无 mtk 着色(第二十六轮像素残差)。
import "monaco-editor/basic-languages/monaco.contribution"; // exports 映射 "./*"→"./esm/vs/*.js"
import { useSignals } from "./store";

(globalThis as Record<string, unknown>).gh = {
  editor: monaco.editor,
  languages: monaco.languages, // wSe @127121 —— markdown 代码块 monaco 着色用
  Uri: monaco.Uri,
};
(globalThis as unknown as Record<string, unknown>).useSignals = useSignals;
