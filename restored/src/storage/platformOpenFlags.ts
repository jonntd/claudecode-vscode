/**
 * platformOpenFlags.ts —— 平台 open 标志（O_NOATIME/O_CLOEXEC/O_CLOFORK）、symlink
 * 前缀映射（/tmp→/private/tmp 等）、fd 身份注册表、探测状态记忆体、终端 ANSI
 * 正则与 reader/latches 注册单例。
 *
 * 来源（vendor/bundle.pretty.js，只读还原）：
 *   - [27148-27153]  BOM 编码嗅探              Px 模块：fxe → sniffEncodingFromBom
 *   - [27154-27157]  流读取字节上限            mxe 模块：jGt/qWr
 *   - [27158-27170]  平台 open 标志            aS 模块：Ys/gxe/YWr/zGt
 *   - [27171-27196]  symlink 前缀映射          _xe 模块：tKr/nKr
 *   - [27197-27237]  探测状态记忆体            yxe 模块：mKr/hKr/gKr/_Kr
 *   - [27212-27259]  fd 身份注册表             Exe 模块：Sxe/bxe/VKr/YKr
 *   - [27260-27285]  darwin 标志               vxe 模块：m5r
 *   - [27273-27310]  reader/latches 注册与 ANSI 正则  Cxe/xxe/Axe/Txe 模块
 *
 * 原始压缩符号 → 新命名对照：
 *   fxe  → sniffEncodingFromBom         Px/mxe/aS/_xe/yxe/Exe/vxe/Cxe/xxe/Axe/Txe → （各装配模块）
 *   jGt  → STREAM_READ_MAX_BYTES(32 MiB)  qWr → STREAM_READ_PAYLOAD_BYTES(jGt-8MiB)
 *   hxe  → fsSyncPlatform                Ys  → O_CLOEXEC_FLAG(darwin 0x1000000 / linux 0x80000 / 0)
 *   gxe  → O_CLOFORK_FLAG(darwin 0x20000000 / 0)   YWr → O_CLOFORK_FLAG_LINUX(linux 0x200000 / 0)
 *   zGt  → O_NOATIME_FLAG(linux/android，fs.constants.O_NOATIME ?? 0)
 *   N3   → fsSyncPlatform（同 hxe）       tKr → SYMLINK_PREFIX_REWRITES      nKr → READONLY_NONBLOCK_CLOEXEC_FLAGS
 *   mKr  → noFollowProbeState            Ds  → identityMemoized（@238：生产构建原样返回对象）
 *   hKr  → NO_PROCFS                     gKr → DESCRIPTOR_PATH_UNREADABLE    _Kr → BOUND_READ_LINK_TO_NOTHING
 *   Sxe  → FdIdentityRegistry            bxe → normalizeIdentityPath         VKr → fdIdentityRegistryMemo
 *   YKr  → fdRegistryTaskRunner（qwe → createKeyedTaskRunner）
 *   m5r  → IS_DARWIN_PLATFORM
 *   wxe  → TerminalTransformRegistry     y5r → terminalTransformRegistry（模块级单例）
 *   ND   → sgrMatcherSource              O5r → SGR_GLOBAL_RE                 P5r → SGR_CR_LF_RE
 *   I5r  → SGR_LINE_END_OR_OSC8_RE
 *   lt   → PerObjectMemo（../core/noWorkingDirError）
 */

import * as fsSyncPlatform from "fs";
import * as pathMod from "path";
import { PerObjectMemo } from "../core/noWorkingDirError";
import { createKeyedTaskRunner } from "./taskQueue";

// ---------------------------------------------------------------------------
// [27148-27153] Px：fxe → sniffEncodingFromBom
// ---------------------------------------------------------------------------

/**
 * fxe → sniffEncodingFromBom：按 BOM 判定解码用编码。
 * 空 → utf8；FF FE（前 2 字节）→ utf16le；EF BB BF → utf8；其余 → utf8。
 */
export function sniffEncodingFromBom(bytes: Uint8Array): "utf8" | "utf16le" {
  if (bytes.byteLength === 0) return "utf8";
  if (bytes.byteLength >= 2) {
    if (bytes[0] === 255 && bytes[1] === 254) return "utf16le";
  }
  if (bytes.byteLength >= 3 && bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191) return "utf8";
  return "utf8";
}

// ---------------------------------------------------------------------------
// [27154-27157] mxe：流读取字节上限
// ---------------------------------------------------------------------------

/** jGt：32 MiB 总上限。 */
export const STREAM_READ_MAX_BYTES = 33554432;

/** qWr：32 MiB - 8 MiB 的载荷上限。 */
export const STREAM_READ_PAYLOAD_BYTES = STREAM_READ_MAX_BYTES - 8388608;

// ---------------------------------------------------------------------------
// [27158-27170] aS：平台 open 标志常量
// ---------------------------------------------------------------------------

/** Ys：O_CLOEXEC 的平台数值（darwin 16777216 / linux、android 524288 / 其余 0）。 */
export const O_CLOEXEC_FLAG =
  process.platform === "darwin"
    ? 16777216
    : process.platform === "linux" || process.platform === "android"
      ? 524288
      : 0;

/** gxe：darwin 的 O_CLOFORK（536870912），其余平台 0。 */
export const O_CLOFORK_FLAG = process.platform === "darwin" ? 536870912 : 0;

/** YWr：linux/android 的 O_CLOFORK（2097152），其余平台 0。 */
export const O_CLOFORK_FLAG_LINUX = process.platform === "linux" || process.platform === "android" ? 2097152 : 0;

/** zGt：linux/android 的 O_NOATIME（缺失时 0）。 */
export const O_NOATIME_FLAG =
  process.platform === "linux" || process.platform === "android" ? (fsSyncPlatform.constants.O_NOATIME ?? 0) : 0;

// ---------------------------------------------------------------------------
// [27171-27196] _xe：symlink 前缀映射与只读打开标志
// ---------------------------------------------------------------------------

/**
 * tKr → SYMLINK_PREFIX_REWRITES：realpath 前缀差异映射表。
 * darwin：/tmp→/private/tmp、/var→/private/var、/etc→/private/etc；
 * linux：/bin→/usr/bin、/lib→/usr/lib、/lib32→/usr/lib32、/lib64→/usr/lib64、
 *        /libx32→/usr/libx32、/sbin→/usr/sbin；其余平台为空表。
 */
export const SYMLINK_PREFIX_REWRITES: [string, string][] =
  process.platform === "darwin"
    ? [
        ["/tmp/", "/private/tmp/"],
        ["/var/", "/private/var/"],
        ["/etc/", "/private/etc/"],
      ]
    : process.platform === "linux"
      ? [
          ["/bin/", "/usr/bin/"],
          ["/lib/", "/usr/lib/"],
          ["/lib32/", "/usr/lib32/"],
          ["/lib64/", "/usr/lib64/"],
          ["/libx32/", "/usr/libx32/"],
          ["/sbin/", "/usr/sbin/"],
        ]
      : [];

/** nKr：只读 + 非阻塞 + O_CLOEXEC 组合标志。 */
export const READONLY_NONBLOCK_CLOEXEC_FLAGS =
  fsSyncPlatform.constants.O_RDONLY | fsSyncPlatform.constants.O_NONBLOCK | O_CLOEXEC_FLAG;

// ---------------------------------------------------------------------------
// [27197-27237] yxe：探测状态记忆体（Ds 生产实现为恒等返回）
// ---------------------------------------------------------------------------

/** noFollow / localVolumes 探测状态（原始字段名保留）。 */
export interface NoFollowProbeState {
  noFollowAny: string;
  localVolumes: unknown;
}

/**
 * Ds（@238-240）→ identityMemoized：生产构建直接返回对象本身（reset 回调保留原语义：
 * 把字段重置回初值）。控制流忠实。
 */
function identityMemoized<T>(value: T, reset: (value: T) => void): T {
  void reset;
  return value;
}

/** mKr → noFollowProbeState：初始 { noFollowAny: "untried", localVolumes: undefined }。 */
export const noFollowProbeState = identityMemoized<NoFollowProbeState>(
  { noFollowAny: "untried", localVolumes: undefined },
  (state) => {
    state.noFollowAny = "untried";
    state.localVolumes = undefined;
  },
);

/** hKr：无 procfs 可用。 */
export const NO_PROCFS: unique symbol = Symbol("no procfs");
/** gKr：描述符路径不可读。 */
export const DESCRIPTOR_PATH_UNREADABLE: unique symbol = Symbol("descriptor path unreadable");
/** _Kr：绑定读的链接目标为空。 */
export const BOUND_READ_LINK_TO_NOTHING: unique symbol = Symbol("boundRead.linkToNothing");

// ---------------------------------------------------------------------------
// [27212-27259] Exe：fd 身份注册表（Sxe/bxe/VKr/YKr）
// ---------------------------------------------------------------------------

/** fd 身份记录（dev/ino/fd）。 */
export interface FdIdentity {
  dev: number;
  ino: number;
  fd: number;
}

/**
 * Sxe → FdIdentityRegistry：按规范化路径登记 fd 身份；同路径重复登记时关闭旧 fd。
 * reset() 关闭全部并清空。
 */
export class FdIdentityRegistry {
  identities = new Map<string, FdIdentity>();

  record(pathText: string, dev: number, ino: number, fd: number): void {
    const normalized = normalizeIdentityPath(pathText);
    const existing = this.identities.get(normalized);
    if (existing) {
      try {
        fsSyncPlatform.closeSync(existing.fd);
      } catch {}
    }
    this.identities.set(normalized, { dev, ino, fd });
  }

  identity(pathText: string): FdIdentity | undefined {
    return this.identities.get(normalizeIdentityPath(pathText));
  }

  reset(): void {
    for (const { fd } of this.identities.values()) {
      try {
        fsSyncPlatform.closeSync(fd);
      } catch {}
    }
    this.identities.clear();
  }
}

/** bxe → normalizeIdentityPath：path.resolve 归一。 */
export function normalizeIdentityPath(pathText: string): string {
  return pathMod.resolve(pathText);
}

/** VKr：per-host FdIdentityRegistry 记忆体（lt → PerObjectMemo）。 */
export const fdIdentityRegistryMemo = new PerObjectMemo<FdIdentityRegistry>(() => new FdIdentityRegistry());

/** YKr：fd 注册表配套按键任务表（qwe → createKeyedTaskRunner）。 */
export const fdRegistryTaskRunner = createKeyedTaskRunner();

// ---------------------------------------------------------------------------
// [27260-27285] vxe：darwin 平台标志
// ---------------------------------------------------------------------------

/** m5r → IS_DARWIN_PLATFORM。 */
export const IS_DARWIN_PLATFORM = process.platform === "darwin";

// ---------------------------------------------------------------------------
// [27273-27310] Cxe/xxe：reader/latches 注册单例与 ANSI 正则
// ---------------------------------------------------------------------------

/**
 * wxe → TerminalTransformRegistry：reader 与 latches 的注册/替换槽
 * （返回旧值）。由输出变换批次消费。
 */
export class TerminalTransformRegistry {
  reader: unknown = null;
  latches: unknown = null;

  registerReader(reader: unknown): unknown {
    const previous = this.reader;
    this.reader = reader;
    return previous;
  }

  registerLatches(latches: unknown): unknown {
    const previous = this.latches;
    this.latches = latches;
    return previous;
  }
}

/** y5r：模块级单例。 */
export const terminalTransformRegistry = new TerminalTransformRegistry();

/** ND → sgrMatcherSource：构造 SGR（CSI …m）正则源，`e` 为中间参数字符类（如 ";:"）。 */
export const sgrMatcherSource = (params: string) => `\\x1b\\[[0-9${params}]*m`;

/** O5r：全局 SGR 序列。 */
export const SGR_GLOBAL_RE = new RegExp(sgrMatcherSource(";:"), "g");
/** P5r：`\r<SGR+>\n` 序列。 */
export const SGR_CR_LF_RE = new RegExp(`\\r((?:${sgrMatcherSource(";:")})+)\\n`, "g");
/** I5r：行尾 SGR 或 OSC-8 超链接前缀。 */
export const SGR_LINE_END_OR_OSC8_RE = new RegExp(`^(?:${sgrMatcherSource(";:")}$|\\x1b\\]8;)`);

// [还原省略] Axe/Txe 模块装配（@27301-27310）仅为 init 依赖声明（Yb/xxe/wx/kn 链）。
