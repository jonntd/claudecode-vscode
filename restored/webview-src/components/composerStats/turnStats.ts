// 输入框工具栏统计的纯派生逻辑（移植自 ZCodium packages/ui/src/v4/composer/turnStats.ts）。
// 口径：CJK 1 字 ≈ 1 token，其余 4 字符 ≈ 1 token；滑动窗口 4000ms。

export const STREAM_WINDOW_MS = 4000;

/** token 粗估：CJK 字符 1 字 ≈ 1 token，其余 4 字符 ≈ 1 token。 */
export function estimateTokens(text: string): number {
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    count += text.charCodeAt(index) > 0x2e7f ? 1 : 0.25;
  }
  return Math.round(count);
}

export function formatTokensPerSecond(tps: number): string {
  const clamped = Math.max(0, tps);
  return clamped >= 10 ? String(Math.round(clamped)) : String(Math.round(clamped * 10) / 10);
}

