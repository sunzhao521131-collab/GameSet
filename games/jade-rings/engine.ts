/**
 * 玉环解扣核心规则（纯逻辑，不依赖 DOM，可在浏览器与 Node 中复用）。
 *
 * 规则（双锁扣夹在相邻两枚玉环身上，两端各要对应玉环的缺口对准它）：
 * 1. 普通玉环有一个 90° 缺口，每点一次顺时针转 90°（缺口方向 0 北 1 东 2 南 3 西）。
 * 2. 银色双锁扣夹在相邻两枚玉环的环身上，两端各由一枚玉环的缺口来解：
 *    - 缺口转到锁扣所在方向，这枚玉环在锁扣这一端就永久松开；
 *    - 双锁扣两端都松开后，锁扣才消失/掉落；只有一端松开时锁扣仍然夹在两环之间。
 * 3. 玉簪按在某一枚玉环的某个方向：缺口转到簪头方向，玉簪即松开。
 * 4. 一枚普通玉环只有在【身上所有锁扣都消失】（双锁扣两端都松开、连主环的锁扣玉环端松开）
 *    且玉簪也已松开之后，才会脱落；不会带着没解开的锁扣先掉走。
 * 5. 红色主环没有缺口、不能转动（连向主环的锁扣只看玉环这一端）；
 *    所有普通玉环清空后，主环自动解开。
 */

export const N = 0;
export const E = 1;
export const S = 2;
export const W = 3;
export const DIR_VEC: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
export const RING_JADE = 0;
export const RING_MAIN = 1;

export interface LevelRing {
  r: number;
  c: number;
  type: number;
  gap: number;
  pin: number;
  color: number;
}

export interface LevelDef {
  id: number;
  chapter: number;
  rows: number;
  cols: number;
  par: number;
  tipKey: string;
  rings: LevelRing[];
  edges: number[][];
}

export interface ChapterDef {
  index: number;
  name: string;
  desc: string;
  from: number;
  to: number;
}

export interface LevelPack {
  version: number;
  chapters: ChapterDef[];
  levels: LevelDef[];
}

export interface PreparedRing {
  r: number;
  c: number;
  type: number;
  gap: number;
  pin: number;
  color: number;
}

export interface AdjEdge {
  j: number;
  dir: number;
}

export interface Prepared {
  id: number;
  rows: number;
  cols: number;
  par: number;
  tipKey: string;
  chapter: number;
  rings: PreparedRing[];
  adj: AdjEdge[][];
  jadeIds: number[];
  mainIds: number[];
}

export interface GameState {
  gaps: number[];
  alive: boolean[];
  /** released[i][k]：第 i 枚玉环是否已经把自己的缺口转到 adj[i][k] 这个锁扣方向上（这一端已松开） */
  released: boolean[][];
  /** pinReleased[i]：第 i 枚玉环上的玉簪是否已松开（没有玉簪时恒为 true） */
  pinReleased: boolean[];
  moves: number;
  boosterUsed: number;
}

export interface Wave {
  rings: number[];
  reason: 'free' | 'hammer' | 'main';
}

export type RotateResult =
  | { ok: true; index: number; from: number; to: number; waves: Wave[] }
  | { ok: false; reason: 'invalid' | 'main' | 'gone' };

export type HammerResult =
  | { ok: true; index: number; waves: Wave[] }
  | { ok: false; reason: 'invalid' | 'main' | 'gone' };

export interface SolvePlan {
  ok: boolean;
  cost: number;
  order: number[];
  targets: number[];
  error?: 'cycle' | 'multi-main' | 'blocked';
}

export interface Hint {
  index: number;
  targetGap: number;
  taps: number;
  remainingCost: number;
  order: number[];
}

/** 一枚玉环当前还差多少步才能把身上所有锁扣/玉簪都松开 */
export interface RingNeed {
  index: number;
  /** 从当前缺口位置顺时针转到“最后一个待松开方向”需要点几次 */
  taps: number;
  /** 还没松开的方向（去重） */
  dirs: number[];
  /** 转满 taps 次时缺口到达的方向（也就是最后一个松开的位置） */
  lastDir: number;
}

export function dirBetween(levelRings: ReadonlyArray<{ r: number; c: number }>, a: number, b: number): number {
  const ringA = levelRings[a];
  const ringB = levelRings[b];
  const dr = ringB.r - ringA.r;
  const dc = ringB.c - ringA.c;
  for (let d = 0; d < 4; d += 1) {
    if (DIR_VEC[d][0] === dr && DIR_VEC[d][1] === dc) return d;
  }
  return -1;
}

export function prepare(level: LevelDef): Prepared {
  const rings: PreparedRing[] = level.rings.map((ring) => ({
    r: ring.r,
    c: ring.c,
    type: ring.type === RING_MAIN ? RING_MAIN : RING_JADE,
    gap: typeof ring.gap === 'number' ? ring.gap : -1,
    pin: typeof ring.pin === 'number' ? ring.pin : -1,
    color: typeof ring.color === 'number' ? ring.color : 1,
  }));
  const adj: AdjEdge[][] = rings.map(() => []);
  (level.edges || []).forEach((edge) => {
    const a = edge[0];
    const b = edge[1];
    if (!rings[a] || !rings[b]) return;
    const ab = dirBetween(rings, a, b);
    const ba = dirBetween(rings, b, a);
    if (ab < 0 || ba < 0) return;
    adj[a].push({ j: b, dir: ab });
    adj[b].push({ j: a, dir: ba });
  });
  return {
    id: level.id,
    rows: level.rows,
    cols: level.cols,
    par: level.par,
    tipKey: level.tipKey || 'buckle',
    chapter: level.chapter || 0,
    rings,
    adj,
    jadeIds: rings.map((ring, i) => (ring.type === RING_JADE ? i : -1)).filter((i) => i >= 0),
    mainIds: rings.map((ring, i) => (ring.type === RING_MAIN ? i : -1)).filter((i) => i >= 0),
  };
}

/** 缺口当前对准的方向上，把该松开的锁扣端 / 玉簪永久松开 */
function releaseAtGap(prepared: Prepared, state: GameState, i: number): void {
  const ring = prepared.rings[i];
  if (ring.type !== RING_JADE) return;
  const gap = state.gaps[i];
  const list = prepared.adj[i];
  const rel = state.released[i];
  for (let k = 0; k < list.length; k += 1) {
    if (!rel[k] && list[k].dir === gap) rel[k] = true;
  }
  if (ring.pin >= 0 && !state.pinReleased[i] && ring.pin === gap) state.pinReleased[i] = true;
}

export function createState(prepared: Prepared): GameState {
  const state: GameState = {
    gaps: prepared.rings.map((ring) => (ring.type === RING_JADE ? ring.gap : -1)),
    alive: prepared.rings.map(() => true),
    released: prepared.adj.map((list) => list.map(() => false)),
    pinReleased: prepared.rings.map((ring) => ring.pin < 0),
    moves: 0,
    boosterUsed: 0,
  };
  // 开局时缺口已经对着某些锁扣 / 玉簪的，视作这些端一开始就是松开的
  for (let k = 0; k < prepared.jadeIds.length; k += 1) {
    releaseAtGap(prepared, state, prepared.jadeIds[k]);
  }
  return state;
}

export function cloneState(state: GameState): GameState {
  return {
    gaps: state.gaps.slice(),
    alive: state.alive.slice(),
    released: state.released.map((row) => row.slice()),
    pinReleased: state.pinReleased.slice(),
    moves: state.moves,
    boosterUsed: state.boosterUsed,
  };
}

export function aliveCount(prepared: Prepared, state: GameState): number {
  let count = 0;
  for (let i = 0; i < prepared.rings.length; i += 1) {
    if (state.alive[i]) count += 1;
  }
  return count;
}

/** 第 j 枚玉环的邻接表里，指向第 i 枚玉环的那一项下标 */
function backIndex(prepared: Prepared, j: number, i: number): number {
  const list = prepared.adj[j];
  for (let t = 0; t < list.length; t += 1) {
    if (list[t].j === i) return t;
  }
  return -1;
}

/**
 * 第 i 枚玉环的第 k 处锁扣是否已经消失：
 * - 玉环这一端必须先松开（缺口转到锁扣方向）；
 * - 邻环若也是普通玉环，邻环那一端也要松开；邻环若是主环（没有缺口），只看玉环这一端。
 */
export function lockGone(prepared: Prepared, state: GameState, i: number, k: number): boolean {
  if (!state.released[i][k]) return false;
  const j = prepared.adj[i][k].j;
  if (prepared.rings[j].type !== RING_JADE) return true;
  const back = backIndex(prepared, j, i);
  if (back < 0) return true;
  return state.released[j][back];
}

/** 第 i 枚玉环是否所有锁扣都已消失、玉簪也已松开（可以脱落） */
export function isRingClear(prepared: Prepared, state: GameState, i: number): boolean {
  const ring = prepared.rings[i];
  if (ring.type !== RING_JADE || !state.alive[i]) return false;
  const rel = state.released[i];
  for (let k = 0; k < rel.length; k += 1) {
    if (!lockGone(prepared, state, i, k)) return false;
  }
  if (ring.pin >= 0 && !state.pinReleased[i]) return false;
  return true;
}

/**
 * 结算自动脱落：凡是身上所有锁扣都已消失、玉簪也已松开的普通玉环立即脱落；
 * 普通玉环清空后主环自动解开。邻环尚未对准的锁扣不会消失，所以玉环不会带着锁扣先掉走；
 * 只有消除时被拆掉锁扣、或整条锁扣两端刚好都松开时，才可能让邻环也跟着凑齐脱落。
 */
export function resolve(prepared: Prepared, state: GameState): Wave[] {
  const waves: Wave[] = [];
  let guard = 0;
  while (guard < 64) {
    guard += 1;
    const free: number[] = [];
    for (let k = 0; k < prepared.jadeIds.length; k += 1) {
      const i = prepared.jadeIds[k];
      if (isRingClear(prepared, state, i)) free.push(i);
    }
    if (free.length) {
      free.forEach((i) => {
        state.alive[i] = false;
      });
      waves.push({ rings: free, reason: 'free' });
      continue;
    }
    let anyJade = false;
    for (let k = 0; k < prepared.jadeIds.length; k += 1) {
      if (state.alive[prepared.jadeIds[k]]) {
        anyJade = true;
        break;
      }
    }
    if (!anyJade) {
      const mains = prepared.mainIds.filter((i) => state.alive[i]);
      if (mains.length) {
        mains.forEach((i) => {
          state.alive[i] = false;
        });
        waves.push({ rings: mains, reason: 'main' });
      }
    }
    break;
  }
  return waves;
}

export function rotate(prepared: Prepared, state: GameState, i: number): RotateResult {
  const ring = prepared.rings[i];
  if (!ring || ring.type !== RING_JADE) {
    return { ok: false, reason: ring && ring.type === RING_MAIN ? 'main' : 'invalid' };
  }
  if (!state.alive[i]) return { ok: false, reason: 'gone' };
  const from = state.gaps[i];
  const to = (from + 1) % 4;
  state.gaps[i] = to;
  state.moves += 1;
  releaseAtGap(prepared, state, i);
  const waves = resolve(prepared, state);
  return { ok: true, index: i, from, to, waves };
}

/**
 * “消除”道具：直接拿走一枚普通玉环（不增加步数，但会记入已用道具）。
 * 压在它身上的锁扣一并拆掉，锁扣另一端的玉环因此少了一处锁扣（可能跟着凑齐而脱落）。
 */
export function hammer(prepared: Prepared, state: GameState, i: number): HammerResult {
  const ring = prepared.rings[i];
  if (!ring) return { ok: false, reason: 'invalid' };
  if (ring.type === RING_MAIN) return { ok: false, reason: 'main' };
  if (!state.alive[i]) return { ok: false, reason: 'gone' };
  state.alive[i] = false;
  state.boosterUsed += 1;
  const list = prepared.adj[i];
  for (let k = 0; k < list.length; k += 1) {
    state.released[i][k] = true;
    const j = list[k].j;
    const back = prepared.adj[j];
    for (let t = 0; t < back.length; t += 1) {
      if (back[t].j === i) state.released[j][t] = true;
    }
  }
  state.pinReleased[i] = true;
  const waves: Wave[] = [{ rings: [i], reason: 'hammer' }];
  waves.push(...resolve(prepared, state));
  return { ok: true, index: i, waves };
}

/** 第 i 枚玉环还要转多少步才能把自己这一侧所有未松开的锁扣端 / 玉簪都转过去；全部转过时返回 null */
export function ringNeed(prepared: Prepared, state: GameState, i: number): RingNeed | null {
  const ring = prepared.rings[i];
  if (ring.type !== RING_JADE || !state.alive[i]) return null;
  const raw: number[] = [];
  const list = prepared.adj[i];
  for (let k = 0; k < list.length; k += 1) {
    if (!state.released[i][k]) raw.push(list[k].dir);
  }
  if (ring.pin >= 0 && !state.pinReleased[i]) raw.push(ring.pin);
  const g = state.gaps[i];
  const seen: Record<number, boolean> = {};
  const dirs: number[] = [];
  let taps = 0;
  let lastDir = g;
  for (let k = 0; k < raw.length; k += 1) {
    const d = raw[k];
    const dist = (d - g + 4) % 4;
    if (dist === 0) continue; // 当前缺口正对着它（理论上一开始就已松开）
    if (seen[d]) continue;
    seen[d] = true;
    dirs.push(d);
    if (dist > taps) {
      taps = dist;
      lastDir = d;
    }
  }
  if (!taps) return null;
  return { index: i, taps, dirs, lastDir };
}

/** 当前局面离通关最少还差多少步（每枚玉环各算各的，互不影响） */
export function remainingCost(prepared: Prepared, state: GameState): number {
  let total = 0;
  for (let k = 0; k < prepared.jadeIds.length; k += 1) {
    const need = ringNeed(prepared, state, prepared.jadeIds[k]);
    if (need) total += need.taps;
  }
  return total;
}

/**
 * 求解当前局面：每枚玉环只需顺时针把缺口依次转过它尚未松开的锁扣方向，
 * 最少步数就是各环“到最后一个待松开方向的顺时针距离”之和。
 */
export function solve(prepared: Prepared, state: GameState): SolvePlan {
  const order: number[] = [];
  const targets: number[] = new Array<number>(prepared.rings.length).fill(-1);
  const needs: RingNeed[] = [];
  let cost = 0;
  for (let k = 0; k < prepared.jadeIds.length; k += 1) {
    const need = ringNeed(prepared, state, prepared.jadeIds[k]);
    if (!need) continue;
    needs.push(need);
    cost += need.taps;
  }
  needs.sort((a, b) => a.taps - b.taps || a.index - b.index);
  for (let k = 0; k < needs.length; k += 1) {
    order.push(needs[k].index);
    targets[needs[k].index] = needs[k].lastDir;
  }
  return { ok: true, cost, order, targets };
}

/** 下一步提示：挑还差步数最少的那枚玉环，让玩家马上能解掉一环 */
export function getHint(prepared: Prepared, state: GameState): Hint | null {
  let best: RingNeed | null = null;
  let total = 0;
  for (let k = 0; k < prepared.jadeIds.length; k += 1) {
    const need = ringNeed(prepared, state, prepared.jadeIds[k]);
    if (!need) continue;
    total += need.taps;
    if (!best || need.taps < best.taps || (need.taps === best.taps && need.index < best.index)) best = need;
  }
  if (!best) return null;
  return {
    index: best.index,
    targetGap: best.lastDir,
    taps: best.taps,
    remainingCost: total,
    order: solve(prepared, state).order,
  };
}

/** 本关开局的最优步数（每枚玉环各算各的，互不影响） */
export function parMoves(prepared: Prepared): number {
  return remainingCost(prepared, createState(prepared));
}

export function isSolved(prepared: Prepared, state: GameState): boolean {
  for (let i = 0; i < prepared.rings.length; i += 1) {
    if (state.alive[i]) return false;
  }
  return true;
}

export function twoStarLimit(prepared: Prepared, par: number): number {
  return par + Math.max(2, Math.ceil(prepared.rings.length * 0.25));
}

export function computeStars(prepared: Prepared, state: GameState, par: number): number {
  if (state.moves <= par && state.boosterUsed === 0) return 3;
  if (state.moves <= twoStarLimit(prepared, par)) return 2;
  return 1;
}
