/**
 * 语音转写（speech-to-text / voice_stream）协议与采集帮手。
 *
 * 来源：vendor/bundle.pretty.js
 *   - 135744-135778  xgr/Agr/Tgr/kgr/KQe/Rgr/Ogr/Pgr → 端点与常量、keyterms 编码
 *   - 135788-135898  qQe → connectSpeechSocket（wss 连接、KeepAlive、消息分流、优雅关闭）
 *   - 135899-135903  VQe → mergeTranscript（interim/final 文本拼接）
 *   - 136014-136018  Mne → NotSignedInError
 *   - 137983-137989  Bgr → pcmRmsLevel（16bit 小端 PCM → 0..1 响度电平）
 *   - 53343-53368    Bx/IAe/rWt/oWt → 原生采集模块加载、rec/arecord 回退命令
 *   - 53369-53440    DAe/LAe/NAe/MAe/UAe/J3 → 麦克风权限与采集启停
 *
 * ws 库契约：原 bundle 通过 vendor `ws` 包（默认导出 WebSocket）建立连接；
 * 本文件只声明最小 interface（SpeechWebSocketLike）与工厂类型，
 * 真实 WebSocket 实现由 extension.ts 接线时注入（createWebSocket 字段）。
 */

import { spawn, execFileSync } from "child_process";
import { SPEECH_TO_TEXT_WS_URL } from "../constants";
import { IDE_CLIENT_PLATFORM, isTruthyEnv } from "../env/subprocessEnv";

/** 语音转写 wss 端点（原始符号: xgr @135744，与 constants.SPEECH_TO_TEXT_WS_URL 一致） */
export const SPEECH_WS_URL = SPEECH_TO_TEXT_WS_URL;

/** KeepAlive 发送间隔（原始符号: Agr @135744 = 8000ms） */
export const KEEPALIVE_INTERVAL_MS = 8000;
/** close() 的强制超时（原始符号: kgr @135744 = 3000ms） */
export const CLOSE_TIMEOUT_MS = 3000;
/** keyterms 头的编码字节上限（原始符号: Ogr @135744 = 1024） */
export const MAX_KEYTERMS_BYTES = 1024;
/** 内置领域关键词（原始符号: Tgr @135744-135761） */
export const DEFAULT_KEYTERMS: readonly string[] = [
  "VS Code",
  "IDE",
  "webview",
  "IntelliSense",
  "MCP",
  "symlink",
  "grep",
  "regex",
  "localhost",
  "codebase",
  "TypeScript",
  "JSON",
  "OAuth",
  "webhook",
  "gRPC",
  "dotfiles",
  "subagent",
  "worktree",
];
/** KeepAlive 帧（原始符号: KQe = JSON.stringify({type:"KeepAlive"})） */
export const KEEPALIVE_MESSAGE = JSON.stringify({ type: "KeepAlive" });
/** CloseStream 帧（原始符号: Rgr = JSON.stringify({type:"CloseStream"})） */
export const CLOSE_STREAM_MESSAGE = JSON.stringify({ type: "CloseStream" });

/** 无转写的静默自动停止阈值（原始符号: lj @40867 = 15000ms） */
export const SILENCE_TIMEOUT_MS = 15000;
/** 最长录音时长（原始符号: Cae @40868 = 120000ms） */
export const MAX_DURATION_MS = 120000;

/** 服务端消息（原始符号: qQe 消息分支 @135842-135856 的判别字段值原样保留）。 */
export type SpeechServerMessage =
  | { type: "TranscriptInterim"; data?: string }
  | { type: "TranscriptText"; data?: string }
  | { type: "TranscriptEndpoint" }
  | { type: "TranscriptError"; description?: string }
  | { type: "error"; message?: string };

/** 事件回调（原始符号: qQe 的 t 参数）。 */
export interface SpeechSocketHandlers {
  onOpen?: () => void;
  onTranscript: (text: string, final: boolean) => void;
  onError: (message: string, meta?: { fatal?: boolean; code?: string | undefined }) => void;
}

/**
 * ws WebSocket 最小契约。原实现为 vendor `ws` 的 WebSocket 实例
 * （readyState 常量 OPEN=1、CLOSED=3），此处只声明用到的成员。
 */
export interface SpeechWebSocketLike {
  readyState: number;
  send(data: string | Buffer): void;
  close(code?: number, reason?: string): void;
  once(event: "close", listener: () => void): unknown;
  on(event: "open", listener: () => void): unknown;
  on(event: "message", listener: (data: unknown) => void): unknown;
  on(event: "error", listener: (err: Error) => void): unknown;
  on(event: "close", listener: () => void): unknown;
}

/** 连接选项（原始符号: qQe 的 n 参数）。 */
export interface SpeechConnectOptions {
  language?: string | undefined;
  extraKeyterms?: string[] | undefined;
  /** 实验门控 tengu_brick_follow：转发打字型 interim */
  typedInterims?: boolean | undefined;
  /** NODE_EXTRA_CA_CERTS/系统商店合并出的 CA 证书 */
  ca?: string | Buffer | string[] | undefined;
}

/** WebSocket 构造工厂（真实实现由 vendor `ws` 提供，接线层注入）。 */
export type SpeechWebSocketFactory = (url: string, options: Record<string, unknown>) => SpeechWebSocketLike;

/**
 * keyterms → `x-config-keyterms` 头（原始符号: Pgr @135768）。
 * 逐条清洗（去逗号、去非 ASCII、压空白），按出现顺序去重，
 * 累计字节超过 1024 时截断，最终逗号拼接。
 */
export function encodeKeyterms(terms: Iterable<string>): string {
  const seen = new Set<string>();
  const kept: string[] = [];
  let total = 0;
  for (const term of terms) {
    const cleaned = term
      .replace(/,/g, " ")
      // eslint-disable-next-line no-control-regex
      .replace(/[^\x20-\x7E]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned || seen.has(cleaned)) continue;
    const cost = cleaned.length + (kept.length > 0 ? 1 : 0);
    if (total + cost > MAX_KEYTERMS_BYTES) break;
    seen.add(cleaned);
    kept.push(cleaned);
    total += cost;
  }
  return kept.join(",");
}

/** 错误对象上的 string code（原始符号: ge @115） */
function errorCodeOf(err: unknown): string | undefined {
  if (err && typeof err === "object" && "code" in err && typeof (err as { code?: unknown }).code === "string") {
    return (err as { code: string }).code;
  }
  return undefined;
}

/** 连接结果（原始符号: qQe 的返回）。 */
export interface SpeechSocketHandle {
  sendAudio(chunk: Buffer): void;
  close(): Promise<void>;
}

/**
 * 建立语音转写 wss 连接（原始符号: qQe @135788）。
 *
 * URL 查询参数（顺序忠实）：encoding=linear16、sample_rate=16000、channels=1、
 * endpointing_ms=300、utterance_end_ms=1000、language（默认 "en"）、
 * use_conversation_engine=true、（CLAUDE_CODE_VOICE_FORWARD_INTERIMS_TYPED 或
 * typedInterims 时）forward_interims=typed。
 *
 * 请求头：Authorization: Bearer <token>、x-app: vscode、
 * anthropic-client-platform: claude_code_vscode、（有词表时）x-config-keyterms；
 * 可选 ca 传入自签 CA。
 *
 * open 后立即发 KeepAlive，之后每 8s（readyState===OPEN 时）续发；
 * TranscriptInterim/TranscriptText → onTranscript(data, false)；
 * TranscriptEndpoint → 冲刷缓冲的 interim 作为 final；
 * TranscriptError/error → onError；连接 error 带 `Unexpected server response: <n>`
 * 且 n∈[400,500) 时标记 fatal。close() 发送 CloseStream 帧，
 * 3s 未收到 close 事件则强制 close()。
 */
export function connectSpeechSocket(
  bearerToken: string,
  handlers: SpeechSocketHandlers,
  options: SpeechConnectOptions = {},
  createWebSocket?: SpeechWebSocketFactory,
): SpeechSocketHandle {
  const forwardTypedInterims =
    isTruthyEnv(process.env.CLAUDE_CODE_VOICE_FORWARD_INTERIMS_TYPED) || (options.typedInterims ?? false);
  const params = new URLSearchParams({
    encoding: "linear16",
    sample_rate: "16000",
    channels: "1",
    endpointing_ms: "300",
    utterance_end_ms: "1000",
    language: options.language ?? "en",
    use_conversation_engine: "true",
    ...(forwardTypedInterims && { forward_interims: "typed" }),
  });
  const keyterms = encodeKeyterms([...DEFAULT_KEYTERMS, ...(options.extraKeyterms ?? [])]);
  // [还原省略] vendor ws 实例化（new WebSocket(url, {headers, ca})），由工厂注入
  const ws = (createWebSocket ?? missingWebSocketFactory)(`${SPEECH_WS_URL}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      "x-app": "vscode",
      "anthropic-client-platform": IDE_CLIENT_PLATFORM,
      ...(keyterms && { "x-config-keyterms": keyterms }),
    },
    ...(options.ca && { ca: options.ca }),
  });
  let keepAliveTimer: ReturnType<typeof setInterval> | null = null;
  let closed = false;
  let pendingFinal = "";
  function stopKeepAlive(): void {
    closed = true;
    if (keepAliveTimer) {
      clearInterval(keepAliveTimer);
      keepAliveTimer = null;
    }
  }
  function flushPendingFinal(): void {
    if (pendingFinal) {
      const text = pendingFinal;
      pendingFinal = "";
      handlers.onTranscript(text, true);
    }
  }
  ws.on("open", () => {
    handlers.onOpen?.();
    ws.send(KEEPALIVE_MESSAGE);
    keepAliveTimer = setInterval(
      (socket) => {
        if (socket.readyState === (SpeechReadyState.OPEN)) socket.send(KEEPALIVE_MESSAGE);
      },
      KEEPALIVE_INTERVAL_MS,
      ws,
    );
  });
  ws.on("message", (raw) => {
    let message: SpeechServerMessage;
    try {
      message = JSON.parse(String(raw)) as SpeechServerMessage;
    } catch {
      return;
    }
    switch (message.type) {
      case "TranscriptInterim":
      case "TranscriptText": {
        if (message.data) {
          pendingFinal = message.data;
          handlers.onTranscript(message.data, false);
        }
        break;
      }
      case "TranscriptEndpoint": {
        if (pendingFinal) {
          const text = pendingFinal;
          pendingFinal = "";
          handlers.onTranscript(text, true);
        }
        break;
      }
      case "TranscriptError":
        handlers.onError(message.description ?? "transcription error");
        break;
      case "error":
        handlers.onError(message.message ?? "server error");
        break;
    }
  });
  ws.on("error", (err: Error) => {
    if (closed) return;
    const match = /^Unexpected server response: (\d+)/.exec(err.message);
    const status = match ? Number(match[1]) : undefined;
    handlers.onError(`WebSocket error: ${err.message}`, {
      fatal: status !== undefined && status >= 400 && status < 500,
      code: errorCodeOf(err),
    });
  });
  ws.on("close", () => {
    flushPendingFinal();
    stopKeepAlive();
  });
  return {
    sendAudio(chunk) {
      if (ws.readyState === SpeechReadyState.OPEN && !closed) ws.send(chunk);
    },
    close() {
      if (closed || ws.readyState === SpeechReadyState.CLOSED) return Promise.resolve();
      return new Promise((resolve) => {
        const timeout = setTimeout(
          (stop, flush, socket, done) => {
            stop();
            flush();
            if (socket.readyState !== SpeechReadyState.CLOSED) socket.close();
            done();
          },
          CLOSE_TIMEOUT_MS,
          stopKeepAlive,
          flushPendingFinal,
          ws,
          resolve,
        );
        if (ws.readyState === SpeechReadyState.OPEN) ws.send(CLOSE_STREAM_MESSAGE);
        ws.once("close", () => {
          clearTimeout(timeout);
          stopKeepAlive();
          resolve();
        });
      });
    },
  };
}

/** ws readyState 常量子集（vendor ws 语义：OPEN=1、CLOSED=3）。 */
export const SpeechReadyState = { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 } as const;

function missingWebSocketFactory(): SpeechWebSocketLike {
  throw Error(
    "No speech WebSocket factory wired: the restored build expects the vendor `ws` implementation to be injected (extension.ts).",
  );
}

/** 转写拼接状态（原始符号: VQe 的 e 参数）。 */
export interface TranscriptState {
  committed: string;
}

/**
 * interim/final 文本拼接（原始符号: VQe @135899）。
 * final：committed 与新句以空格连接；interim：committed + 空格 + 新 interim。
 */
export function mergeTranscript(state: TranscriptState, text: string, final: boolean): string {
  if (final) {
    state.committed = state.committed ? `${state.committed} ${text.trim()}` : text.trim();
    return state.committed;
  }
  const separator = state.committed ? " " : "";
  return state.committed + separator + text.trim();
}

/** 未登录错误（原始符号: Mne @136014；上层据此把错误归类为 not_signed_in）。 */
export class NotSignedInError extends Error {
  constructor() {
    super("No OAuth token available for speech-to-text");
  }
}

/**
 * 16bit 小端 PCM → 0..1 响度电平（原始符号: Bgr @137983）。
 * RMS → dBFS（满幅 32768），(-70dB..-10dB) 映射到 0..1，再压 0.2 起步、
 * 0.7 次幂并放大 1.4 倍，钳制到 [0,1]。
 */
export function pcmRmsLevel(pcm: Buffer): number {
  const frames = pcm.length >> 1;
  if (frames === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i + 1 < pcm.length; i += 2) {
    let sample = pcm[i] | (pcm[i + 1] << 8);
    if (sample & 32768) sample -= 65536;
    sumSquares += sample * sample;
  }
  const rms = Math.sqrt(sumSquares / frames) / 32768;
  const db = 20 * Math.log10(rms || 1e-10);
  const normalized = Math.max(0, Math.min(1, (db + 70) / 60));
  const shaped = Math.max(0, normalized - 0.2) / 0.8;
  return Math.min(1, Math.pow(shaped, 0.7) * 1.4);
}

/**
 * 原生音频采集模块最小契约（原始符号: Bx 加载的 audio-capture.node @53343）。
 * microphoneAuthorizationStatus：0=待授权 1/2=拒绝 3=已授权（仅 macOS 有值）。
 */
export interface AudioCaptureBackend {
  isRecording(): boolean;
  startRecording(onChunk: (chunk: Buffer) => void, onStop: () => void): boolean;
  stopRecording(): void;
  microphoneAuthorizationStatus?(): number;
}

/** 采集模块加载器（真实实现按 `${arch}-${platform}/audio-capture.node` require，接线层注入）。 */
export type AudioCaptureBackendLoader = () => AudioCaptureBackend | null;

/** rec/arecord 回退命令参数（原始符号: rWt/oWt @53356-53357）。 */
const REC_ARGS = ["-q", "--buffer", "1024", "-t", "raw", "-r", "16000", "-e", "signed", "-b", "16", "-c", "1", "-"];
const ARECORD_ARGS = ["-q", "-f", "S16_LE", "-r", "16000", "-c", "1", "-t", "raw"];

let shellRecorderCache: "rec" | "arecord" | false | undefined;
let fallbackProcess: ReturnType<typeof spawn> | null = null;

/** 查找 rec/arecord 回退录制器（原始符号: IAe @53360；结果缓存）。 */
export function findShellRecorder(): "rec" | "arecord" | false {
  if (shellRecorderCache !== undefined) return shellRecorderCache;
  const finder = process.platform === "win32" ? "where" : "which";
  for (const cmd of ["rec", "arecord"] as const) {
    try {
      execFileSync(finder, [cmd], { stdio: "ignore", windowsHide: true });
      shellRecorderCache = cmd;
      return cmd;
    } catch {
      // 继续尝试下一个
    }
  }
  shellRecorderCache = false;
  return false;
}

/** 是否有可用采集通道（原始符号: DAe @53369）：原生模块或 rec/arecord 之一。 */
export function hasAudioCapture(loader: AudioCaptureBackendLoader): boolean {
  return loader() !== null || findShellRecorder() !== false;
}

/** 麦克风是否被系统拒绝（原始符号: LAe @53372；状态 1/2 视为拒绝）。 */
export function isMicDenied(loader: AudioCaptureBackendLoader): boolean {
  const backend = loader();
  if (!backend?.microphoneAuthorizationStatus) return false;
  const status = backend.microphoneAuthorizationStatus();
  return status === 1 || status === 2;
}

/**
 * 等待麦克风授权（原始符号: NAe @53378）。
 * 已拒绝 → 抛 "Microphone access is denied in system settings"；
 * 待授权 → 触发一次授权请求并每 200ms 轮询，30s 内未通过则抛
 * "Microphone permission prompt timed out"。
 */
export async function awaitMicPermission(
  loader: AudioCaptureBackendLoader,
  signal?: AbortSignal | undefined,
): Promise<void> {
  const backend = loader();
  if (!backend?.microphoneAuthorizationStatus) return;
  let status = backend.microphoneAuthorizationStatus();
  if (status === 1 || status === 2) throw Error("Microphone access is denied in system settings");
  if (status !== 0) return;
  if (!backend.startRecording(() => {}, () => {})) return;
  const deadline = Date.now() + 30000;
  try {
    while (status === 0 && Date.now() < deadline && !signal?.aborted) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      status = backend.microphoneAuthorizationStatus();
    }
  } finally {
    backend.stopRecording();
  }
  if (signal?.aborted) return;
  if (status !== 3) {
    throw Error(
      status === 0 ? "Microphone permission prompt timed out" : "Microphone access is denied in system settings",
    );
  }
}

/** PCM 块是否含非零采样（原始符号: MAe @53398）。 */
export function hasAudioSignal(chunk: Buffer): boolean {
  for (let i = 0; i + 1 < chunk.length; i += 2) {
    if (chunk[i] !== 0 || chunk[i + 1] !== 0) return true;
  }
  return false;
}

/**
 * 启动音频采集（原始符号: UAe @53405）。
 * 原生模块已在录/成功开录 → "native"；否则 rec/arecord spawn 回退
 * （stdout 帧回调 onChunk），都没有则抛错；返回采集后端标识。
 */
export function startAudioCapture(
  onChunk: (chunk: Buffer) => void,
  loader: AudioCaptureBackendLoader,
): "native" | "rec" | "arecord" {
  const backend = loader();
  if (backend) {
    if (backend.isRecording()) return "native";
    if (backend.startRecording(onChunk, () => {})) return "native";
  }
  if (fallbackProcess) return shellRecorderCache || "rec";
  const recorder = findShellRecorder();
  if (!recorder) {
    throw Error(
      backend
        ? "Native audio capture failed to open the default input device, and no rec/arecord fallback was found"
        : "No audio recording backend available (native module failed to load and rec/arecord not found)",
    );
  }
  fallbackProcess = spawn(recorder, recorder === "rec" ? REC_ARGS : ARECORD_ARGS, {
    stdio: ["ignore", "pipe", "ignore"],
    windowsHide: true,
  });
  fallbackProcess.stdout?.on("data", onChunk);
  fallbackProcess.on("error", () => {
    fallbackProcess = null;
  });
  fallbackProcess.on("exit", () => {
    fallbackProcess = null;
  });
  return recorder;
}

/** 停止音频采集（原始符号: J3 @53428）：原生停录或 kill 回退进程。 */
export function stopAudioCapture(loader: AudioCaptureBackendLoader): void {
  const backend = loader();
  if (backend?.isRecording()) {
    backend.stopRecording();
    return;
  }
  if (fallbackProcess) {
    fallbackProcess.kill();
    fallbackProcess = null;
  }
}
