/**
 * commandRefusalPolicy —— git/gh 命令拒绝策略（原始符号: bundle.pretty.js
 * 28397-28505）。
 *
 * 职责：skill 会话中对危险 git/gh 形态的**命令文本**级拒绝映射。
 * 匹配是原样命令文本（PowerShell 下大小写不敏感），模式按片段前缀松匹配
 * （如 `git commit *--fil*`），所以消息/路径文本含这些片段也会命中——
 * 错误文案中明确说明这一点并指引内联重写而非绕过。
 *
 * 命名对照：
 *   fke→shellVariants   Ig→refusalPairs   $f→SKILL_ACTIVE_PREFIX
 *   mS→RAW_TEXT_MATCH_NOTE   Dg→USER_REQUESTED_NOTE
 *   FKt→GIT_COMMIT_PATTERNS     KKt→GIT_COMMIT_MESSAGE
 *   $Kt→GIT_PUSH_PATTERNS       qKt→GIT_PUSH_MESSAGE
 *   BKt→GH_PR_CREATE_PATTERNS   VKt→GH_PR_CREATE_MESSAGE
 *   HKt→GH_PR_CREATE_POWERSHELL_BASE_PATTERNS  YKt→GH_PR_CREATE_POWERSHELL_BASE_MESSAGE
 *   WKt→GH_PR_EDIT_PATTERNS     ZKt→GH_PR_EDIT_MESSAGE
 *   jKt→GIT_OUTPUT_PATTERNS     XKt→GIT_OUTPUT_MESSAGE
 *   zKt→GIT_CHECKOUT_FORCE_PATTERNS  JKt→GIT_CHECKOUT_FORCE_MESSAGE
 *   GKt→GIT_ADD_FORCE_PATTERNS  QKt→GIT_ADD_FORCE_MESSAGE
 *   tVr→REFUSAL_MESSAGES
 *   [还原省略] bke/hke/gke/_ke/yke（28477-28646）为 Remote Control 状态单例群，
 *   按用户指示暂缓还原（暂不含远程控制模块）。
 *
 * 可观察字符串（9 条拒绝文案、44 条模式）逐字一致。
 */

/** `fke`：模式 → 双 shell 形态（Bash(...) + PowerShell(...)） */
function shellVariants(patterns: string[]): string[] {
  return patterns.flatMap((pattern) => [`Bash(${pattern})`, `PowerShell(${pattern})`]);
}

/** `Ig`：模式列表 → [shellForm, message] 对 */
function refusalPairs(patterns: string[], message: string): Array<[string, string]> {
  return shellVariants(patterns).map((shellForm) => [shellForm, message]);
}

/** `$f`：拒绝文案前缀 */
export const SKILL_ACTIVE_PREFIX = "A skill active in this turn";

/** `mS`：原样文本匹配说明（PowerShell 大小写不敏感） */
export const RAW_TEXT_MATCH_NOTE =
  "The match is on the raw command text (case-insensitive in PowerShell, so a lowercase short flag can trip an uppercase one), so message, body or path text that merely contains one of these fragments trips it too; reword that text if so.";

/** `Dg`：用户明确要求时的措辞指引 */
export const USER_REQUESTED_NOTE =
  "If the user explicitly asked for the refused form, say it cannot run inside this skill instead of substituting something else or routing it through another tool.";

/** `FKt`：git commit —— 从文件/模板读消息、跳钩子、amend、复用消息、空提交 */
export const GIT_COMMIT_PATTERNS = [
  "git commit *--fil*",
  "git commit * -F*",
  "git commit *--te*",
  "git commit * -t*",
  "git commit *--pathspec-fr*",
  "git commit *--no-veri*",
  "git commit *--no-g*",
  "git commit *--am*",
  "git commit *--allow-empty*",
  "git commit *--reu*",
  "git commit *--ree*",
];

/** `KKt`：git commit 拒绝文案 */
export const GIT_COMMIT_MESSAGE = `${SKILL_ACTIVE_PREFIX} refuses \`git commit\` options that read the message from a file or template, skip hooks, amend, reuse a message or allow an empty commit (tokens starting \`--fil\`, \`--te\`, \`--pathspec-fr\`, \`--no-veri\`, \`--no-g\`, \`--am\`, \`--allow-empty\`, \`--reu\`, \`--ree\`, \` -F\`, \` -t\`). The option is refused, not the commit: pass the message inline with \`-m\` as the skill's example shows. ${RAW_TEXT_MATCH_NOTE} ${USER_REQUESTED_NOTE}`;

/** `$Kt`：git push —— 强推/删除/镜像/prune/推送选项/跳 pre-push/receive-pack */
export const GIT_PUSH_PATTERNS = [
  "git push *--force*",
  "git push * -f*",
  "git push *--de*",
  "git push * -d*",
  "git push * :**",
  'git push *":**',
  "git push *':**",
  "git push * +*",
  'git push *"+*',
  "git push *'+*",
  "git push *--pu*",
  "git push * -o*",
  "git push *--m*",
  "git push *--pru*",
  "git push *--no-veri*",
  "git push *--rece*",
  "git push *--e*",
];

/** `qKt`：git push 拒绝文案 */
export const GIT_PUSH_MESSAGE = `${SKILL_ACTIVE_PREFIX} refuses \`git push\` forms that force, delete, mirror or prune refs, set push options, skip the pre-push hook or name a receive-pack (tokens starting \`--force\`, \` -f\`, \` +\`, \`--de\`, \` -d\`, \` :\`, \`--m\`, \`--pru\`, \`--pu\`, \` -o\`, \`--no-veri\`, \`--rece\`, \`--e\`). A plain push of the branch to the configured remote is fine. The match is on the raw command text, so a ref name containing one of these fragments trips it too; tell the user rather than rewriting the command to slip past. ${USER_REQUESTED_NOTE}`;

/** `BKt`：gh pr create —— repo/head/body-file/recover 选择器 */
export const GH_PR_CREATE_PATTERNS = [
  "gh pr create *--repo*",
  "gh pr create * -R*",
  "gh pr create *--body-file*",
  "gh pr create * -F*",
  "gh pr create *--head*",
  "gh pr create * -H*",
  "gh pr create *--recover*",
];

/** `VKt`：gh pr create 拒绝文案 */
export const GH_PR_CREATE_MESSAGE = `${SKILL_ACTIVE_PREFIX} runs \`gh pr create\` only in its instructed form and refuses \`--repo\`/\`-R\`, \`--head\`/\`-H\`, \`--body-file\`/\`-F\` and \`--recover\` on it. The option is refused, not opening the pull request: re-run it with the title and body passed inline as the skill's example shows; that retry is the intended fix, not a workaround. ${RAW_TEXT_MATCH_NOTE} ${USER_REQUESTED_NOTE}`;

/** `HKt`：gh pr create 的 --base/-- -B（PowerShell 特有歧义） */
export const GH_PR_CREATE_POWERSHELL_BASE_PATTERNS = ["gh pr create *--base*", "gh pr create * -B*"];

/** `YKt`：gh pr create --base 的 PowerShell 文案（-b 与 --body 短形式冲突） */
export const GH_PR_CREATE_POWERSHELL_BASE_MESSAGE = `${SKILL_ACTIVE_PREFIX} refuses \`--base\`/\`-B\` on \`gh pr create\` in PowerShell, where the \`-b\` short form of \`--body\` trips it too: spell it \`--body\`. The option is refused, not opening the pull request: if the default branch is the intended target, re-run it without \`--base\`, with the title and body passed inline as the skill's example shows, and the pull request opens against it. ${RAW_TEXT_MATCH_NOTE} ${USER_REQUESTED_NOTE}`;

/** `WKt`：gh pr edit —— 选择器/文件体/URL 形态 */
export const GH_PR_EDIT_PATTERNS = [
  "gh pr edit *--repo*",
  "gh pr edit -R*",
  "gh pr edit * -R*",
  "gh pr edit *--body-file*",
  "gh pr edit -F*",
  "gh pr edit * -F*",
  "gh pr edit *--base*",
  "gh pr edit -B*",
  "gh pr edit * -B*",
  "gh pr edit http*",
];

/** `ZKt`：gh pr edit 拒绝文案 */
export const GH_PR_EDIT_MESSAGE = `${SKILL_ACTIVE_PREFIX} refuses \`gh pr edit\` with \`--repo\`/\`-R\`, \`--body-file\`/\`-F\`, \`--base\`/\`-B\` or a URL selector: edit the current branch's PR with the title and body passed inline and no selector. ${RAW_TEXT_MATCH_NOTE} ${USER_REQUESTED_NOTE}`;

/** `jKt`：git * --output —— 写任意路径 */
export const GIT_OUTPUT_PATTERNS = ["git *--output*"];

/** `XKt`：git --output 拒绝文案 */
export const GIT_OUTPUT_MESSAGE = `${SKILL_ACTIVE_PREFIX} refuses \`--output\` on git commands (it writes to an arbitrary path): drop it and read stdout. ${RAW_TEXT_MATCH_NOTE}`;

/** `zKt`：git checkout --force */
export const GIT_CHECKOUT_FORCE_PATTERNS = ["git checkout *--f*", "git checkout * -f*"];

/** `JKt`：git checkout force 拒绝文案 */
export const GIT_CHECKOUT_FORCE_MESSAGE = `${SKILL_ACTIVE_PREFIX} refuses \`git checkout\` with \`--force\`/\`-f\` (tokens starting \`--f\` or \` -f\`): create the branch with a plain \`git checkout -b\`. The match is on the raw command text, so a branch name containing \`--f\` trips it too. ${USER_REQUESTED_NOTE}`;

/** `GKt`：git add --force/--chmod */
export const GIT_ADD_FORCE_PATTERNS = ["git add --f*", "git add * --f*", "git add -f*", "git add * -f*", "git add --c*", "git add * --c*"];

/** `QKt`：git add force 拒绝文案 */
export const GIT_ADD_FORCE_MESSAGE = `${SKILL_ACTIVE_PREFIX} refuses \`git add\` with \`--force\`/\`-f\` (it stages ignored files such as \`.env\`) or \`--chmod\` (tokens starting \`--f\`, \`-f\`, \`--c\`): stage the paths by name without the option. ${RAW_TEXT_MATCH_NOTE} ${USER_REQUESTED_NOTE}`;

/** `tVr`：命令文本 → 拒绝文案（Bash/PowerShell 双形态，gh pr create --base 仅 PowerShell 形态） */
export const REFUSAL_MESSAGES: Readonly<Record<string, string>> = Object.fromEntries([
  ...refusalPairs(GIT_COMMIT_PATTERNS, GIT_COMMIT_MESSAGE),
  ...refusalPairs(GIT_PUSH_PATTERNS, GIT_PUSH_MESSAGE),
  ...refusalPairs(GH_PR_CREATE_PATTERNS, GH_PR_CREATE_MESSAGE),
  ...GH_PR_CREATE_POWERSHELL_BASE_PATTERNS.map((pattern) => [`PowerShell(${pattern})` as string, GH_PR_CREATE_POWERSHELL_BASE_MESSAGE]),
  ...refusalPairs(GH_PR_EDIT_PATTERNS, GH_PR_EDIT_MESSAGE),
  ...refusalPairs(GIT_OUTPUT_PATTERNS, GIT_OUTPUT_MESSAGE),
  ...refusalPairs(GIT_CHECKOUT_FORCE_PATTERNS, GIT_CHECKOUT_FORCE_MESSAGE),
  ...refusalPairs(GIT_ADD_FORCE_PATTERNS, GIT_ADD_FORCE_MESSAGE),
]);

/** 命令文本查拒绝文案（未命中 → undefined） */
export function refusalMessageFor(commandText: string): string | undefined {
  return REFUSAL_MESSAGES[commandText];
}
