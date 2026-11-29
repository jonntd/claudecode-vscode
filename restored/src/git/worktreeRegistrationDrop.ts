/**
 * worktreeRegistrationDrop —— worktree git 注册清理（win32 专用）
 * （原始符号: bundle.pretty.js 135932-136011）。
 *
 * 职责：Windows 上删除 worktree 目录后，其 git 注册（.git/worktrees/<id>）
 * 不会随目录删除而消失（POSIX 上 rm -rf worktree 即可），因此通过
 * `claude drop-worktree-registrations --json` 子命令清理。失败按原因分类
 * 警告（太旧不支持 --json / wrapper 太旧 / 超限 / 超时 / 意外停止 / 部分 kept）。
 *
 * 命名对照：
 *   ZQe→dropOutcomesSchema  Igr→SUBCOMMAND="drop-worktree-registrations"
 *   Dgr→makeWorktreeRegistrationDropper  Lgr→stopReasonText
 *   XQe→registrationSubject  QQe→worktreeRegistrationDropperFor（win32 才有）
 *   Ngr→isSameDrivePath（win32 盘符大小写等价）
 *   ——  → rs→runClaudeJsonSubcommand、Ui→binaryInfo、km→cleanErrorMessage、
 *   N_→parseJsonOutput、Ft→errorToString、cn→sessionIdOrNull、
 *   JQe→os.tmpdir（均复用 bridge/claudeCommandRunner 与既有模块）。
 *
 * 可观察字符串（警告文案 8 条）逐字一致。
 * eet→RC_AUTO_ON_DISCLOSURES_KEY / Mne→SpeechOAuthMissingError / SB / Nne
 * （135999-136022：远控披露键与 speech/env 助手属远控与终端域，按指示暂缓。）
 */

import * as os from "os";
import { cleanErrorMessage, parseJsonOutput, runClaudeJsonSubcommand, type ClaudeBinaryInfo, type SubcommandResult } from "../bridge/claudeCommandRunner";
import { z } from "zod";

/** `ZQe`：drop 子命令输出 schema */
const dropOutcomesSchema = z.object({
  ok: z.literal(true),
  outcomes: z.array(z.union([z.object({ outcome: z.enum(["dropped", "none"]) }), z.object({ outcome: z.literal("kept"), reason: z.string() })])),
});

/** `Igr`：子命令名 */
export const SUBCOMMAND = "drop-worktree-registrations";

export interface WorktreeDropLogger {
  warn: (message: string) => void;
}

type BinaryFactory = () => ClaudeBinaryInfo;

export interface WorktreeDropInput {
  repoRoot: string;
  worktreePaths: string[];
}

/** `Lgr`：停止原因文案 */
function stopReasonText(reason: "output" | "timeout" | "unexpected"): string {
  switch (reason) {
    case "output":
      return "Claude Code printed more than 1 MB";
    case "timeout":
      return "Claude Code timed out";
    case "unexpected":
      return "Claude Code stopped unexpectedly";
  }
}

/** `XQe`：警告主语 */
function registrationSubject(worktreePaths: string[], repoRoot: string): string {
  return worktreePaths.length === 1
    ? `The git registration of ${worktreePaths[0]!} in ${repoRoot}`
    : `The git registrations of ${worktreePaths.join(", ")} in ${repoRoot}`;
}

/** `Dgr`：构造 drop 执行器（binaryFactory 注入子命令运行器） */
export function makeWorktreeRegistrationDropper(binaryFactory: BinaryFactory, logger: WorktreeDropLogger): (input: WorktreeDropInput) => Promise<void> {
  return async ({ repoRoot, worktreePaths }) => {
    const warnLeft = (reason: string, paths: string[] = worktreePaths) => logger.warn(`${registrationSubject(paths, repoRoot)} ${paths.length === 1 ? "was" : "were"} left in place: ${reason}`);
    const warnMaybe = (reason: string) => logger.warn(`${registrationSubject(worktreePaths, repoRoot)} may have been left in place: ${reason}`);
    try {
      const binaryInfo = binaryFactory();
      const result = await runClaudeJsonSubcommand({ binaryInfo, subcommand: SUBCOMMAND, input: { repoRoot, worktreePaths }, cwd: os.tmpdir() });
      if (result.code === null) {
        warnMaybe(stopReasonText(result.stopped ?? "unexpected"));
        return;
      }
      if (result.code !== 0) {
        const stderr = cleanErrorMessage(result.stderr);
        warnLeft(
          stderr !== undefined && /unknown option '--json'/.test(stderr)
            ? (binaryInfo as ClaudeBinaryInfo & { viaProcessWrapper?: boolean }).viaProcessWrapper
              ? "the Claude Code run by the claudeCode.claudeProcessWrapper setting is too old to drop worktree registrations; update the Claude Code that wrapper runs"
              : "this Claude Code is too old to drop worktree registrations"
            : (stderr ?? `Claude Code exited with code ${result.code}`),
        );
        return;
      }
      const parsed = parseJsonOutput(result.stdout);
      const validated = parsed !== undefined ? dropOutcomesSchema.safeParse(parsed) : undefined;
      const outcomes = validated?.success ? (validated.data as { outcomes: Array<{ outcome: "dropped" | "none" | "kept"; reason?: string }> }).outcomes : undefined;
      if (outcomes === undefined || outcomes.length !== worktreePaths.length) {
        warnMaybe("Claude Code did not report what it dropped");
        return;
      }
      for (const [index, worktreePath] of worktreePaths.entries()) {
        const outcome = outcomes[index];
        if (outcome?.outcome === "kept") warnLeft(outcome.reason!, [worktreePath]);
      }
    } catch (error) {
      warnLeft(error instanceof Error ? error.message : String(error));
    }
  };
}

/** `QQe`：win32 才返回 drop 执行器（其余平台目录删除即完成） */
export function worktreeRegistrationDropperFor(binaryFactory: BinaryFactory, logger: WorktreeDropLogger, platform: NodeJS.Platform = process.platform): ((input: WorktreeDropInput) => Promise<void>) | undefined {
  return platform === "win32" ? makeWorktreeRegistrationDropper(binaryFactory, logger) : undefined;
}

/** `Ngr`：win32 盘符大小写等价路径判定 */
export function isSameDrivePath(left: string, right: string): boolean {
  if (left === right) return true;
  return (
    process.platform === "win32" &&
    left.length === right.length &&
    left.charAt(1) === ":" &&
    left.charAt(0).toLowerCase() === right.charAt(0).toLowerCase() &&
    left.slice(1) === right.slice(1)
  );
}

