/** mulberry32：状态是一个 32 位无符号整数，纯函数推进，便于快照回退与离线复现 */

export function nextRng(state: number): { state: number; value: number } {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { state: s, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

export function normalizeSeed(seed: number): number {
  const n = Math.floor(seed) >>> 0;
  return (n ^ 0x9e3779b9) >>> 0;
}

/** Fisher–Yates 洗牌，返回新数组与新的随机状态 */
export function shuffled<T>(items: readonly T[], rngState: number): { items: T[]; state: number } {
  const out = items.slice();
  let state = rngState >>> 0;
  for (let i = out.length - 1; i > 0; i -= 1) {
    const step = nextRng(state);
    state = step.state;
    const j = Math.floor(step.value * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return { items: out, state };
}
