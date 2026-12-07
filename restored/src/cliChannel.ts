/**
 * cliChannel —— launch_claude 的真实 CLI 子进程通道。
 *
 * 复刻原版 processTransport (Y4e) 的 spawn 形态：
 *   claude --output-format stream-json --verbose --input-format stream-json
 *          [--resume <uuid>] [--permission-mode <mode>]
 *
 * stdout 每行一个 JSON（system/init、assistant、user、result...），逐行
 * 解析后经 pushIo 以 {type:"io_message", channelId, message} 推回 webview。
 * 用户输入经 sendToCli 归一化为 CLI stream-json user 行写入 stdin。
 *
 * 命名对照：无原始符号（组合层，由 webviewProtocol 调用）。
 */

import { spawn, type ChildProcess } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

/** 活跃通道表：channelId → CLI 子进程 */
const channels = new Map<string, ChildProcess>();

/** webview 最近一次选择的模型（set_model），后续 launch 传 --model */
let lastSelectedModel: string | undefined;

const VALID_PERMISSION_MODES = ["default", "acceptEdits", "plan", "bypassPermissions"];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 单引号 shell 转义（参数均来自内部枚举/UUID，防御性处理即可） */
function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** 定位 claude 可执行文件（GUI 应用 PATH 受限，逐个探测常见安装位） */
export function resolveClaudeBinary(): string | undefined {
  const candidates = [
    "/opt/homebrew/bin/claude",
    "/usr/local/bin/claude",
    path.join(os.homedir(), ".claude", "local", "claude"),
    path.join(os.homedir(), ".local", "bin", "claude"),
  ];
  for (const candidate of candidates) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // try next
    }
  }
  return undefined;
}

export interface LaunchCliOptions {
  channelId: string;
  cwd: string;
  resume?: string;
  permissionMode?: string;
  /** 推一条消息回 webview（io_message 封装由调用方负责） */
  pushIo: (channelId: string, message: Record<string, unknown>) => void;
  log: (msg: string) => void;
}

export interface LaunchCliResult {
  /** true=真实 CLI 已启动；false=未找到 CLI（调用方走 mock） */
  cli: boolean;
  reason?: string;
}

/** spawn claude 子进程并把 stdout JSON 行推回 webview */
export function launchCliChannel(opts: LaunchCliOptions): LaunchCliResult {
  const bin = resolveClaudeBinary();
  if (!bin) return { cli: false, reason: "claude binary not found" };

  const args = ["--output-format", "stream-json", "--verbose", "--input-format", "stream-json"];
  // 仅对真实 UUID 会话恢复；mock id（sess-001 等）会让 CLI 报 No conversation found
  if (opts.resume && UUID_RE.test(opts.resume)) args.push("--resume", opts.resume);
  if (opts.permissionMode && VALID_PERMISSION_MODES.includes(opts.permissionMode)) {
    args.push("--permission-mode", opts.permissionMode);
  }
  if (lastSelectedModel) args.push("--model", lastSelectedModel);

  opts.log(`[cli] spawn ${bin} ${args.join(" ")} (cwd=${opts.cwd})`);
  // GUI 启动的扩展宿主不继承 shell profile 里的 API 代理环境
  // （ANTHROPIC_BASE_URL 等），经登录 shell 启动以补全用户环境。
  const previous = channels.get(opts.channelId);
  if (previous && previous !== undefined) {
    channels.delete(opts.channelId);
    try {
      previous.kill("SIGTERM");
    } catch {
      // 忽略已退出进程
    }
  }
  const shellCmd = `exec ${shellQuote(bin)} ${args.map(shellQuote).join(" ")}`;
  const child = spawn("/bin/zsh", ["-l", "-c", shellCmd], {
    cwd: opts.cwd,
    env: { ...process.env, CLAUDE_CODE_ENTRYPOINT: "vscode" },
  });
  channels.set(opts.channelId, child);
  child.stdin?.on("error", (e: Error) => {
    opts.log(`[cli] stdin error: ${e.message}`);
  });

  let buf = "";
  let sawResult = false;
  child.stdout?.on("data", (chunk: Buffer) => {
    buf += chunk.toString();
    let idx: number;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(line) as Record<string, unknown>;
      } catch {
        opts.log(`[cli] non-JSON stdout: ${line.slice(0, 160)}`);
        continue;
      }
      if (parsed.type === "result") sawResult = true;
      opts.pushIo(opts.channelId, parsed);
    }
  });

  child.stderr?.on("data", (c: Buffer) => {
    const text = c.toString().trim();
    if (text) opts.log(`[cli stderr] ${text.slice(0, 400)}`);
  });

  child.on("error", (e: Error) => {
    opts.log(`[cli] spawn error: ${e.message}`);
    if (channels.get(opts.channelId) === child) channels.delete(opts.channelId);
    if (!sawResult) {
      sawResult = true;
      opts.pushIo(opts.channelId, {
        type: "result",
        subtype: "error_during_execution",
        uuid: `spawn-err-${Date.now()}`,
        session_id: opts.resume ?? "",
        duration_ms: 0,
        num_turns: 0,
        usage: {},
      });
    }
  });

  child.on("exit", (code: number | null) => {
    opts.log(`[cli] exit code=${code}`);
    if (channels.get(opts.channelId) === child) channels.delete(opts.channelId);
    // 流意外结束（无 result）时补一个 result，让 webview 结束回合而不挂 busy
    if (!sawResult) {
      sawResult = true;
      opts.pushIo(opts.channelId, {
        type: "result",
        subtype: code === 0 ? "success" : "error_during_execution",
        uuid: `exit-${Date.now()}`,
        session_id: opts.resume ?? "",
        duration_ms: 0,
        num_turns: 0,
        usage: {},
      });
    }
  });

  return { cli: true };
}

/** 用户输入写入 CLI stdin（归一化为 stream-json user 行） */
export function sendToCli(channelId: string, userMessage: Record<string, unknown>): boolean {
  const child = channels.get(channelId);
  if (!child?.stdin?.writable) return false;
  const m = userMessage as Record<string, unknown>;
  const inner = (m.message && typeof m.message === "object" ? m.message : m) as Record<string, unknown>;
  let content = inner.content;
  if (typeof content === "string") content = [{ type: "text", text: content }];
  const payload = { type: "user", message: { role: "user", content: content ?? [] } };
  try {
    child.stdin.write(JSON.stringify(payload) + "\n");
    return true;
  } catch {
    return false;
  }
}

/** 中断当前回合：先补 result 再 SIGINT，避免 webview 报连接中断 */
export function interruptCli(channelId: string, pushIo: LaunchCliOptions["pushIo"]): boolean {
  const child = channels.get(channelId);
  if (!child) return false;
  pushIo(channelId, {
    type: "result",
    subtype: "success",
    uuid: `interrupt-${Date.now()}`,
    session_id: "",
    duration_ms: 0,
    num_turns: 0,
    usage: {},
  });
  child.kill("SIGINT");
  return true;
}

/** 关闭通道（webview 侧 close_channel） */
export function closeCliChannel(channelId: string): void {
  const child = channels.get(channelId);
  if (!child) return;
  try {
    child.stdin?.end();
    child.kill("SIGTERM");
  } catch {
    // already dead
  }
  channels.delete(channelId);
}

export function cliChannelCount(): number {
  return channels.size;
}

/** webview 的 set_model 选择 → 下一次 launch 的 --model */
export function setLastSelectedModel(model: string | undefined): void {
  lastSelectedModel = model || undefined;
}
