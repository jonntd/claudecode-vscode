/**
 * bootstrap —— 打包入口（package.json main → out/extension.js）。
 *
 * 职责：在 activate 之前装配激活依赖（wiring.createActivationDeps → extension.configureActivationDeps），
 * 然后调用完整激活链（extension.activate / deactivate）。
 *
 * 装配说明：
 *  - PanelControllerLike（WebviewViewProvider）自管 webview HTML/CSP（panelController.getHtmlForWebview），
 *    并承担全部 registerWebviewViewProvider / registerWebviewPanelSerializer 注册（extension.activateCore）；
 *    本文件不再生成任何 HTML。
 *  - 输出通道 "Claude VSCode"（原始 Oe.window.createOutputChannel("Claude VSCode", {log:true})，
 *    Q_r@143084）由 activateWithDeps 创建。
 */

import { activate as extensionActivate, configureActivationDeps, deactivate } from "./extension";
import { createActivationDeps } from "./wiring";

import type * as vscode from "vscode";

/**
 * 扩展激活入口（VSCode 约定的 exports.activate）：
 * 先装配激活依赖，再进入完整激活链（原始 Q_r@143079）。
 */
export function activate(context: vscode.ExtensionContext): void {
  configureActivationDeps(createActivationDeps(context));
  extensionActivate(context);
}

/** 扩展停用（VSCode 约定的 exports.deactivate；原始 iyr@143500）。 */
export { deactivate };
