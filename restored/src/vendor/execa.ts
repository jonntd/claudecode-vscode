/**
 * vendor/execa —— execa 镜像（原 bundle: 15199-16027；maxBuffer 1e8、$(g_e)/execaSync(DC)、
 * cross-spawn/signal-exit/get-stream/human-signals 系为传递依赖）。
 *
 * 上游为 ESM-only 包：运行时经 require 加载（esbuild 打包时内联 ESM 依赖），
 * 类型经带 resolution-mode 的 import type 解析其自带 .d.ts。
 */
const execaModule: typeof import("execa", { with: { "resolution-mode": "import" } }) = require("execa");
export default execaModule;
