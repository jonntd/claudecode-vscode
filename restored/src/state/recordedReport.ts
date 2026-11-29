/**
 * recordedReport —— 第三方 provider 判定持久化（原始符号 une@135017-135044）。
 *
 * 来源：vendor/bundle.pretty.js
 *   - [135005]  `dJe` = require("crypto")（w0 用，见 loginLabel）
 *   - [135006]  `Z$` = "lastProviderVerdictThirdParty"（存储键）
 *   - [135008-135012]  `C0`：读侧 —— workspaceState 优先（boolean 即返），
 *                      否则 globalState === true
 *   - [135014-135017]  `jmr`：写侧 —— workspace/global 双写（值未变跳过）
 *   - [135019-135044]  `une` 类：noteReport / noteProbeUnanswered / save
 *
 * 原始压缩符号 → 新命名对照表：
 *   Z$  → LAST_PROVIDER_VERDICT_THIRD_PARTY_KEY   C0 → readThirdPartyVerdict
 *   jmr → writeThirdPartyVerdict                  une → RecordedReport
 *   Nf  → isThirdPartyProviderName（state/authManager）
 *
 * seed 契约：AuthManager 的两个方法（authManager.ts noteRecordedApiProvider/
 * retireRecordedReport），按结构子集注入。
 * 消费点：PanelControllerDeps.createRecordedReport（panelController.ts:561）。
 */

import * as vscode from "vscode";
import { isThirdPartyProviderName } from "./authManager";

/** `Z$`（@135006）：第三方判定存储键（workspace/global 双位）。 */
export const LAST_PROVIDER_VERDICT_THIRD_PARTY_KEY = "lastProviderVerdictThirdParty";

/** `C0`（@135008-135012）：读第三方判定 —— workspaceState 优先，回落 globalState。 */
export function readThirdPartyVerdict(context: vscode.ExtensionContext): boolean {
  const workspaceValue = context.workspaceState.get(LAST_PROVIDER_VERDICT_THIRD_PARTY_KEY);
  if (typeof workspaceValue === "boolean") return workspaceValue;
  return context.globalState.get(LAST_PROVIDER_VERDICT_THIRD_PARTY_KEY) === true;
}

/** `jmr`（@135014-135017）：写第三方判定 —— 双位写，值未变跳过。 */
async function writeThirdPartyVerdict(context: vscode.ExtensionContext, value: boolean): Promise<void> {
  for (const store of [context.workspaceState, context.globalState]) {
    if (store.get(LAST_PROVIDER_VERDICT_THIRD_PARTY_KEY) !== value) await store.update(LAST_PROVIDER_VERDICT_THIRD_PARTY_KEY, value);
  }
}

/** une.seed 的结构子集（AuthManager 侧两个方法）。 */
export interface RecordedReportSeed {
  /** `une` noteReport 分支：记录本次 apiProvider 判定 */
  noteRecordedApiProvider(provider: unknown): void;
  /** `une` noteProbeUnanswered 分支：撤回已有记录 */
  retireRecordedReport(): void;
}

/** noteReport 的 report 形状（消费点 panelController.ts:1818/2252/2037）。 */
export interface RecordedReportInput {
  apiProvider?: unknown;
  /** true = 该会话来自其他文件夹，只累积标记不落盘 */
  otherFolder?: boolean;
}

/** `une`（@135019-135044）。 */
export class RecordedReport {
  context: vscode.ExtensionContext;
  seed: RecordedReportSeed;
  onSaveFailed: (error: unknown) => void;
  thirdPartyNamedHere = false;

  constructor(context: vscode.ExtensionContext, seed: RecordedReportSeed, onSaveFailed: (error: unknown) => void) {
    this.context = context;
    this.seed = seed;
    this.onSaveFailed = onSaveFailed;
  }

  /** `une.noteReport`：apiProvider 缺省不动；otherFolder 只累积 thirdPartyNamedHere；否则记录 + 落盘。 */
  noteReport(report: RecordedReportInput): void {
    if (report.apiProvider === undefined) return;
    const verdict = isThirdPartyProviderName(report.apiProvider as string);
    if (report.otherFolder) {
      this.thirdPartyNamedHere ||= verdict;
      return;
    }
    this.thirdPartyNamedHere = verdict;
    this.seed.noteRecordedApiProvider(report.apiProvider);
    this.save(verdict);
  }

  /** `une.noteProbeUnanswered`：已在本会话命名第三方则不动；否则撤回记录并落盘 false。 */
  noteProbeUnanswered(): void {
    if (this.thirdPartyNamedHere) return;
    this.seed.retireRecordedReport();
    this.save(false);
  }

  /** `une.save`：落盘（异步失败走 onSaveFailed）。 */
  save(value: boolean): void {
    writeThirdPartyVerdict(this.context, value).then(undefined, this.onSaveFailed);
  }
}
