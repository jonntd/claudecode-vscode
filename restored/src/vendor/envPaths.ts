/**
 * vendor/envPaths —— env-paths 镜像（原 bundle: 16883-16897 与 75249-75283 内联两份；
 * darwin/win32/XDG 三分支原文、lK("claude-cli")/KQr 调用）。
 *
 * 上游为 ESM-only 包：运行时经 require 加载（esbuild 打包时内联 ESM 依赖），
 * 类型经带 resolution-mode 的 import type 解析其自带 .d.ts。
 */
const envPathsFn: typeof import("env-paths", { with: { "resolution-mode": "import" } }) = require("env-paths");
export default envPathsFn;
