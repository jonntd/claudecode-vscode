/**
 * sdkSuggestions —— 主动建议生成器（原始符号: Q9e @119971-120002 及其依赖族 119791-119970）。
 *
 * 用 haiku 模型基于 git 状态 + 近期会话生成 0-4 条下一步操作建议，
 * 消费点为 cliBridgeManager.generateAndPushProactiveSuggestions（原始 @128062-128087，
 * CLAUDE_PROACTIVE_SUGGESTIONS !== "true" 时短路）→ resolveDeps 缺省装配见
 * bridge/cliBridgeManager.ts 的 generateProactiveSuggestions 槽位。
 *
 * 流程（原始逐字）：
 *   1. `kor` gatherGitState：email + BI/Ub status + branch + 近期 commit + diff
 *      （经 Im=Pn("git", args, {cwd, env: Eu(), timeout: Su})；BI/Ub/jI 由注入方复用
 *      gitEnvHardening 的 GIT_NO_OPTIONAL_LOCKS_ARG/GIT_IGNORE_SUBMODULES_ARG）
 *   2. `Ror` gatherRecentActivity：Qn.load(e, t).fetchSessions(n)（@54972/@54858）
 *      最近 5 条会话的 summary（由注入方接 cli-storage/sessionListPipeline.listSessions）
 *   3. `Oor` buildSuggestionPrompt：拼接 system prompt 上下文
 *   4. `cWe`（@109041-109045）spawn SDK query → 流式收集 assistant text
 *      （注入方接 sdk-glue/sdkQueryFactory.launchWarmSdkQuery，即 jZ+zZ 链）
 *   5. `Por` parseSuggestions：从回复中提取 JSON 数组（≤4 条）
 *
 * 命名对照（原始压缩符号 → 新命名）：
 *   Q9e→generateSuggestions  Cor→SUGGESTIONS_SYSTEM_PROMPT（45 行全文照录）
 *   jJ→GIT_DIFF_NO_EXT_ARGS  xor→WORKING_TREE_DIFF_LIMIT(8000)  Aor→STATUS_LIMIT(2000)
 *   Tor→DIFF_STAT_LIMIT(2000)  J9e→PROMPT_LIMIT(200)  Ik→truncateWithNote
 *   kor→gatherGitState  Ror→gatherRecentActivity  Oor→buildSuggestionPrompt
 *   Por→parseSuggestions  Im→（注入 runGit）  BI/Ub→gitEnvHardening 常量复用
 *   cWe→（注入 createSdkQuery）  Qn→cli-storage/sessionListPipeline（注入 fetchSessions）
 *
 * [还原注] 相比上一版骨架的修正（均按 bundle 逐字核对）：
 *   - kor 的 status/diff 带 BI/Ub 前缀、workingTreeDiff 带 `-c diff.autoRefreshIndex=false`
 *     且以 `Ub HEAD` 为参数、近期 diff 以 `${f}^..HEAD` 为区间、空 hash 集返回 exitCode 0；
 *   - kor 的回退字符串（"No uncommitted changes"/"No recent changes"/"unknown"/
 *     "No recent commits"）与截断上限（status 2000 / diff stat 2000 / diff 8000 / prompt 200）；
 *   - Por 的正则为 `/\[[\s\S]*\]/`（上一版误作字符类 `/[[\s\S]*]/`，恒只匹配单字符）。
 */

// ---------------------------------------------------------------------------
// 系统提示词（原始 Cor，全文照录）
// ---------------------------------------------------------------------------

/** `Cor`：建议生成的系统提示词（45 行原文） */
export const SUGGESTIONS_SYSTEM_PROMPT = `You suggest what a developer might want to do next based on their current work.

Study the diff carefully. What is this person actually building? What's the next meaningful piece of work?

Suggest real work, not tiny fixes:
- "Add error handling to the processOrder function" is a code review comment
- "Add error handling throughout the order processing flow" is real work
- Think about what would actually move the project forward, not just polish one line

Your suggestions should be honest and specific to THIS code:
- Reference actual function names, files, or patterns you see in the diff
- If something looks incomplete, offer to help finish it - not just point it out
- If you see a pattern emerging, offer to extend it to related areas

What makes a good suggestion:
- It's meaningful work that would actually help, not a nitpick
- It shows you understand what they're building
- The developer thinks "yes, that would be useful"

Think about the product, not just the code:
- What would make this feature better for users?
- Is there a related capability that would be natural to add?
- What might users expect that isn't there yet?

What to avoid:
- Tiny incremental fixes that read like code review line comments
- Generic suggestions that could apply to any codebase
- Suggesting "commit" just because there are changes
- Overpromising - be realistic about scope

Aim to delight:
- A suggestion that makes them think "oh, I hadn't thought of that but yes!"
- Noticing something clever they could do, not just the obvious next step
- Showing genuine insight into their work, not just pattern matching

If you see non-trivial changes, offering to review the approach can be valuable.

Respond with a JSON array (0-4 suggestions, fewer is fine, empty if nothing clearly helpful):
[
  {
    "title": "Short title (5-10 words)",
    "description": "What this involves, referencing their specific code",
    "prompt": "Direct prompt for this task"
  }
]

Only output the JSON array.`;

/** `jJ`（@119838）：git diff 禁用扩展参数 */
const GIT_DIFF_NO_EXT_ARGS = ["--no-ext-diff", "--no-textconv", "--submodule=short"];

/** git 超时/截断常量（原始 xor/Aor/Tor/J9e） */
const WORKING_TREE_DIFF_LIMIT = 8000; // xor
const STATUS_LIMIT = 2000; // Aor
const DIFF_STAT_LIMIT = 2000; // Tor
const PROMPT_LIMIT = 200; // J9e

/** `Ik`（@119846-119853）：截断并加注释（逐字） */
function truncateWithNote(text: string, limit: number, kind: string): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}\n... (${kind} truncated)`;
}

/** `Im`（@119839-119841）的注入面：Pn("git", args, {cwd, env, timeout}) 的结果投影。 */
export type RunGit = (args: string[], cwd: string) => Promise<{ stdout: string; exitCode: number }>;

// ---------------------------------------------------------------------------
// git 状态收集（原始 kor @119854-119896）
// ---------------------------------------------------------------------------

export interface GitState {
  status: string;
  branch: string;
  recentCommits: string;
  diff: string;
  workingTreeDiff: string;
}

/** `kor`：收集 git 分支/状态/最近提交/diff（BI/Ub 前缀与回退字符串逐字） */
export async function gatherGitState(cwd: string, runGit: RunGit): Promise<GitState> {
  const email = (await runGit(["config", "user.email"], cwd).catch(() => ({ stdout: "", exitCode: 1 }))).stdout.trim();
  const [status, branch, recentCommits, diff, workingTreeDiff] = await Promise.all([
    // BI, "status", "--porcelain", Ub
    runGit(["--no-optional-locks", "status", "--porcelain", "--ignore-submodules=dirty"], cwd).catch(() => ({ stdout: "", exitCode: 1 })),
    runGit(["rev-parse", "--abbrev-ref", "HEAD"], cwd).catch(() => ({ stdout: "", exitCode: 1 })),
    runGit(["log", "--oneline", "-10", ...(email ? ["--fixed-strings", `--author=${email}`] : [])], cwd).catch(() => ({ stdout: "", exitCode: 1 })),
    (async () => {
      if (!email) return runGit(["diff", ...GIT_DIFF_NO_EXT_ARGS, "--stat", "HEAD~5..HEAD"], cwd);
      const hashes = (
        await runGit(["log", "--oneline", "-5", "--fixed-strings", `--author=${email}`, "--format=%H"], cwd).catch(() => ({
          stdout: "",
          exitCode: 1,
        }))
      ).stdout
        .trim()
        .split("\n")
        .filter(Boolean);
      if (hashes.length === 0) return { stdout: "", exitCode: 0 };
      const lastHash = hashes.at(-1);
      return runGit(["diff", ...GIT_DIFF_NO_EXT_ARGS, "--stat", `${lastHash}^..HEAD`], cwd).catch(() => ({ stdout: "", exitCode: 1 }));
    })(),
    runGit(["-c", "diff.autoRefreshIndex=false", "diff", ...GIT_DIFF_NO_EXT_ARGS, "--ignore-submodules=dirty", "HEAD"], cwd).catch(() => ({
      stdout: "",
      exitCode: 1,
    })),
  ]);
  const statusText = status.stdout.trim() || "No uncommitted changes";
  const diffText = diff.stdout.trim() || "No recent changes";
  const workingTreeDiffText = workingTreeDiff.stdout.trim();
  return {
    status: truncateWithNote(statusText, STATUS_LIMIT, "status"),
    branch: branch.stdout.trim() || "unknown",
    recentCommits: recentCommits.stdout.trim() || "No recent commits",
    diff: truncateWithNote(diffText, DIFF_STAT_LIMIT, "diff stat"),
    workingTreeDiff: truncateWithNote(workingTreeDiffText, WORKING_TREE_DIFF_LIMIT, "diff"),
  };
}

// ---------------------------------------------------------------------------
// 近期会话活动收集（原始 Ror @119897-119909）
// ---------------------------------------------------------------------------

export interface RecentActivity {
  recentPrompts: string[];
  lastSessionSummary: string | null;
}

/** Ror 的会话行（Qn.fetchSessions 的 summary/lastModified 投影）。 */
export interface SessionSummaryRow {
  summary: string;
  lastModified: number;
}

/** `Ror`：最近 5 条会话的 summary（Qn.load(e, t).fetchSessions(n) 由注入方实现） */
export async function gatherRecentActivity(
  cwd: string,
  logger: SuggestionsLogger,
  includeProgrammatic: boolean,
  fetchSessions: (cwd: string, includeProgrammatic: boolean) => Promise<SessionSummaryRow[]>,
): Promise<RecentActivity> {
  try {
    const sessions = (await fetchSessions(cwd, includeProgrammatic)).sort((left, right) => right.lastModified - left.lastModified).slice(0, 5);
    const recentPrompts = sessions
      .map((session) => session.summary)
      .filter((summary) => summary && summary !== "No prompt")
      .map((summary) => truncateWithNote(summary, PROMPT_LIMIT, "prompt"));
    const lastSessionSummary = sessions[0]?.summary ? truncateWithNote(sessions[0].summary, PROMPT_LIMIT, "summary") : null;
    return { recentPrompts, lastSessionSummary };
  } catch (error) {
    logger.warn(`Failed to gather recent activity: ${error}`);
    return { recentPrompts: [], lastSessionSummary: null };
  }
}

// ---------------------------------------------------------------------------
// 提示词构建（原始 Oor @119910-119950）
// ---------------------------------------------------------------------------

/** `Oor`：git 状态 + 近期活动 → 完整提示词（分段与换行逐字） */
export function buildSuggestionPrompt(gitState: GitState, activity: RecentActivity): string {
  const lines: string[] = [];
  lines.push("## Current Git State");
  lines.push(`Branch: ${gitState.branch}`);
  lines.push(`\nUncommitted changes:\n${gitState.status}`);
  lines.push(`\nRecent commits by this user:\n${gitState.recentCommits}`);
  if (gitState.diff) lines.push(`\nRecent changes summary (this user's work):\n${gitState.diff}`);
  if (gitState.workingTreeDiff) {
    lines.push(`\n## Current Uncommitted Changes (diff)`);
    lines.push("This shows the actual code changes in progress. Use this to understand what the developer is working on:");
    lines.push("```diff");
    lines.push(gitState.workingTreeDiff);
    lines.push("```");
  }
  if (activity.recentPrompts.length > 0) {
    lines.push(`\n## Recent Conversation Topics`);
    activity.recentPrompts.forEach((prompt, index) => {
      lines.push(`${index + 1}. ${prompt}`);
    });
  }
  lines.push(`\n## Task`);
  lines.push(
    "Based on this context, suggest up to 4 helpful next steps the developer is likely to want to take. Only include suggestions you are confident about - fewer is better.",
  );
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// 建议解析（原始 Por @119951-119970）
// ---------------------------------------------------------------------------

export interface ConversationSuggestion {
  title: string;
  description: string;
  prompt: string;
}

/** `Por`：从模型回复中提取 JSON 数组（≤4 条；正则逐字） */
export function parseSuggestions(response: string): ConversationSuggestion[] {
  try {
    const match = response.match(/\[[\s\S]*\]/);
    if (!match) return [];
    const parsed: unknown = JSON.parse(match[0]);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ConversationSuggestion =>
          typeof item === "object" && item !== null && typeof (item as any).title === "string" && typeof (item as any).description === "string" && typeof (item as any).prompt === "string",
      )
      .slice(0, 4);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// 主入口（原始 Q9e @119971-120002）
// ---------------------------------------------------------------------------

/** Q9e 的 logger 面（原始 n.warn/n.error）。 */
export interface SuggestionsLogger {
  warn(message: string): void;
  error(message: string): void;
}

/** Q9e 的入参（原始 e 的解构面）。 */
export interface ProactiveSuggestionsInput {
  cwd: string;
  logger: SuggestionsLogger;
  pathToClaudeCodeExecutable: string;
  executableArgs?: string[];
  env?: Record<string, string | undefined>;
  includeProgrammatic?: boolean;
}

/** `cWe`（@109041-109045）的注入面：单轮 SDK query（jZ+zZ 装配后的消息流）。 */
export type CreateSuggestionsQuery = (args: {
  prompt: string;
  options: {
    cwd: string;
    permissionMode: string;
    model: string;
    systemPrompt: string;
    thinking: { type: "disabled" };
    pathToClaudeCodeExecutable: string;
    executableArgs?: string[];
    env?: Record<string, string | undefined>;
    persistSession: false;
    stderr: (data: string) => void;
  };
}) => AsyncIterable<{ type: string; message?: { content?: Array<{ type: string; text?: string }> } }>;

/** Q9e 的模块级依赖注入面（原为模块内 Im/Qn/cWe 直引）。 */
export interface GenerateSuggestionsDeps {
  runGit: RunGit;
  fetchSessions: (cwd: string, includeProgrammatic: boolean) => Promise<SessionSummaryRow[]>;
  createSdkQuery: CreateSuggestionsQuery;
}

/** `Q9e`：生成会话建议（haiku 模型；失败收敛为空建议并 error 日志，文案逐字） */
export async function generateSuggestions(input: ProactiveSuggestionsInput, deps: GenerateSuggestionsDeps): Promise<{ suggestions: ConversationSuggestion[] }> {
  const { cwd, logger, pathToClaudeCodeExecutable, executableArgs, env, includeProgrammatic = true } = input;
  try {
    const [gitState, activity] = await Promise.all([
      gatherGitState(cwd, deps.runGit),
      gatherRecentActivity(cwd, logger, includeProgrammatic, deps.fetchSessions),
    ]);
    const prompt = buildSuggestionPrompt(gitState, activity);
    const query = deps.createSdkQuery({
      prompt,
      options: {
        cwd,
        permissionMode: "default",
        model: "claude-haiku-4-5-20251001",
        systemPrompt: SUGGESTIONS_SYSTEM_PROMPT,
        thinking: { type: "disabled" },
        pathToClaudeCodeExecutable,
        executableArgs,
        env,
        persistSession: false,
        stderr: (data: string) => {
          logger.warn(`[Claude STDERR] ${data}`);
        },
      },
    });
    let responseText = "";
    for await (const message of query) {
      if (message.type === "assistant" && message.message?.content) {
        for (const block of message.message.content) {
          if (block.type === "text") responseText += block.text;
        }
      }
    }
    return { suggestions: parseSuggestions(responseText) };
  } catch (error) {
    logger.error(`Failed to generate suggestions: ${error}`);
    return { suggestions: [] };
  }
}
