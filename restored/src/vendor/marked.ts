/**
 * vendor/marked —— markdown 渲染镜像（原 bundle: 132507-134341；
 * defaults(gfm/breaks/pedantic/walkTokens)、Parser/Lexer/Renderer 全件）。
 *
 * 上游为 ESM-only 包：运行时经 require 加载（esbuild 打包时内联 ESM 依赖），
 * 类型经带 resolution-mode 的 import type 解析其自带 .d.ts。
 */
const markedNamespace: typeof import("marked", { with: { "resolution-mode": "import" } }) = require("marked");
export default markedNamespace;
