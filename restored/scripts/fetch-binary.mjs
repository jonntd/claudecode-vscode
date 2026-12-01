#!/usr/bin/env node
/**
 * fetch-binary.mjs — 下载官方 Claude Code 原生二进制到扩展资源目录。
 *
 * 来源：npm 包 @anthropic-ai/claude-code-<platform>@<version>（内部为 SEA
 * 单文件可执行文件，package/claude 或 package/claude.exe）。
 * 落盘：resources/native-binaries/<platform>/claude[.exe]，与
 * src/bridge/claudeBinary.ts 的 findBundledBinaryPath() 查找约定逐字对齐。
 *
 * 参考：CometixSpace/claude-code 的 scripts/fetch-and-process.mjs 中
 * downloadFromNpm() 路径。差异：还原扩展直接 spawn 裸 SEA 二进制，
 * 无需其 extract-worker / patchSplitEsm / 平台 npm 包封装那一大套。
 *
 * 用法：
 *   node scripts/fetch-binary.mjs --version 2.1.317 --platform darwin-arm64
 *   node scripts/fetch-binary.mjs --version 2.1.317 --platform all
 */

import { execFileSync } from "node:child_process";
import { chmod, mkdir, mkdtemp, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SCRIPT_DIR, "..");

/** 官方 SEA 二进制的 8 个平台，与 claudeBinary.ts 目录约定一一对应。 */
const SEA_PLATFORMS = [
  "darwin-arm64",
  "darwin-x64",
  "linux-arm64",
  "linux-x64",
  "linux-arm64-musl",
  "linux-x64-musl",
  "win32-arm64",
  "win32-x64",
];

function parseArgs() {
  const flags = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--version" && argv[i + 1]) flags.version = argv[++i];
    else if (argv[i] === "--platform" && argv[i + 1]) flags.platform = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") flags.help = true;
  }
  if (flags.help || !flags.version || !flags.platform) {
    console.error("Usage: node scripts/fetch-binary.mjs --version <ver> --platform <platform|all>");
    console.error(`Platforms: ${SEA_PLATFORMS.join(", ")}, all`);
    process.exit(flags.help ? 0 : 1);
  }
  if (flags.platform !== "all" && !SEA_PLATFORMS.includes(flags.platform)) {
    console.error(`Unsupported platform: ${flags.platform}`);
    console.error(`Expected one of: ${SEA_PLATFORMS.join(", ")}, all`);
    process.exit(1);
  }
  return flags;
}

async function fetchOne(version, platform) {
  const binary = platform.startsWith("win32") ? "claude.exe" : "claude";
  const spec = `@anthropic-ai/claude-code-${platform}@${version}`;
  const destDir = join(ROOT, "resources", "native-binaries", platform);
  const dest = join(destDir, binary);
  await mkdir(destDir, { recursive: true });
  const tmpDir = await mkdtemp(join(ROOT, ".tmp-fetch-binary-"));

  try {
    console.log(`[fetch-binary] ↓ ${spec}`);
    const packStdout = execFileSync("npm", ["pack", spec, "--pack-destination", tmpDir], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 600_000,
      stdio: ["ignore", "pipe", "inherit"],
    });
    const tgzName = packStdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .reverse()
      .find((line) => line.endsWith(".tgz"));
    if (!tgzName) {
      throw new Error(`unexpected npm pack output: ${packStdout.trim()}`);
    }

    // BSD tar (macOS) 与 GNU tar (Linux) 均支持精确路径 + --strip-components=1，
    // 无需 --wildcards（那是参考脚本在 glob 抽取时才需要的）。
    const extractDir = join(tmpDir, "x");
    await mkdir(extractDir, { recursive: true });
    execFileSync(
      "tar",
      ["xzf", join(tmpDir, tgzName), "-C", extractDir, "--strip-components=1", `package/${binary}`],
      { stdio: "inherit", timeout: 600_000 },
    );

    const src = join(extractDir, binary);
    await rm(dest, { force: true });
    await rename(src, dest);
    if (!platform.startsWith("win32")) await chmod(dest, 0o755);

    const size = (await stat(dest)).size;
    console.log(`[fetch-binary] ✓ ${platform} → ${dest} (${(size / 1024 / 1024).toFixed(0)} MB)`);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  const { version, platform } = parseArgs();
  const targets = platform === "all" ? SEA_PLATFORMS : [platform];
  for (const target of targets) {
    await fetchOne(version, target);
  }
  console.log(`[fetch-binary] done (${targets.length} platform(s))`);
}

main().catch((err) => {
  console.error(`[fetch-binary] FAILED: ${err.message}`);
  process.exit(1);
});
