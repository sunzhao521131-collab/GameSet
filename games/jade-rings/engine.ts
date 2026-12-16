/**
 * 玉环解扣核心规则（纯逻辑，不依赖 DOM，可在浏览器与 Node 中复用）。
 *
 * 规则（按端松开、环落带扣、连环脱落）：
 * 1. 普通玉环有一个 90° 缺口，每次顺时针或逆时针转 90° 记 1 步（缺口方向 0 北 1 东 2 南 3 西）；
 *    界面上按住玉环拖动，松手吸附到最近的 90°，拖动方向决定转向。
 * 2. 银色双锁扣夹在相邻两枚玉环的环身上，两端各由对应玉环的缺口来松：
 *    - 某端玉环把缺口转到锁扣所在方向，只松开这一端（`released[i][k] = true`，不改邻环那一端）；
 *    - 只松开一端、甚至两端都松开，锁扣都不会先消失——锁扣一直留在盘上，直到与它相连的
 *      某枚玉环脱落（被转开、或消除）时，才跟着一起消失。
 *    开局缺口就已经朝向某处锁扣 / 玉簪的，开局即算这一端松开（`createState` 先按初始缺口结算一遍）。
 * 3. 玉簪按在某一枚玉环的某个方向：缺口转到簪头方向，玉簪即松开、消失。
 * 4. 一枚普通玉环要把自己身上的每一处锁扣端都松开（玉簪也松开）才会脱落；邻环不替它转缺口。
 *    一枚玉环脱落后，与它相连的锁扣整条消失，锁扣另一端也随之松开——邻环可能因此凑齐自己的
 *    所有锁扣端，连锁脱落。
 * 5. 红色主环没有缺口、不能转动（连向主环的锁扣只能由玉环这一端把缺口转过去松开；
 *    主环那一端在存活期间始终夹着）；所有普通玉环清空后，主环自动解开。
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
  /** released[i][k]：第 i 枚玉环在 adj[i][k] 这处锁扣的这一端是否已松开（本环缺口转到该方向，或相连玉环脱落带松） */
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

/** `turn` 一次拖拽可能连续转过多个 90°（正数为顺时针、负数为逆时针） */
export type TurnResult =
  | { ok: true; index: number; from: number; to: number; steps: number; dir: 1 | -1; waves: Wave[] }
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

/** 一枚玉环在最优方案里还要转几次（已脱落或不需要再转时为 null） */
export interface RingNeed {
  index: number;
  taps: number;
  dirs: number[];
  lastDir: number;
}

interface Plan {
  ok: boolean;
  cost: number;
  taps: number[];
  targets: number[];
  order: number[];
  /** routes[i]：第 i 环在最优方案里的转动序列（+1 顺时针、-1 逆时针） */
  routes: number[][];
}

interface PlanOption {
  mask: number;
  cost: number;
  endGap: number;
  moves: number[];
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
    gap: typeof ring.gap === 'number' ? ring.gap : 0,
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

export function createState(prepared: Prepared): GameState {
  const state: GameState = {
    gaps: prepared.rings.map((ring) => (ring.type === RING_JADE ? ring.gap : -1)),
    alive: prepared.rings.map(() => true),
    released: prepared.adj.map((list) => list.map(() => false)),
    pinReleased: prepared.rings.map((ring) => ring.pin < 0),
    moves: 0,
    boosterUsed: 0,
  };
  // 开局缺口就已经朝向某处锁扣 / 玉簪的，这一端开局即算松开
  prepared.jadeIds.forEach((i) => unlockAtGap(prepared, state, i));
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

/** 转动第 i 枚玉环后：只松开本环这一端（缺口转到锁扣方向 / 簪头方向），锁扣仍留盘上 */
function unlockAtGap(prepared: Prepared, state: GameState, i: number): void {
  const ring = prepared.rings[i];
  if (ring.type !== RING_JADE) return;
  const gap = state.gaps[i];
  const list = prepared.adj[i];
  for (let k = 0; k < list.length; k += 1) {
    if (list[k].dir === gap && !state.released[i][k]) state.released[i][k] = true;
  }
  if (ring.pin >= 0 && ring.pin === gap) state.pinReleased[i] = true;
}

/**
 * 第 i 枚玉环第 k 处锁扣是否已经消失：锁扣只有在与它相连的某枚玉环脱落（消除）后才消失，
 * 仅靠缺口转开（哪怕两端都转开）都不会先消失。
 */
export function lockGone(prepared: Prepared, state: GameState, i: number, k: number): boolean {
  const j = prepared.adj[i][k].j;
  return !state.alive[i] || !state.alive[j];
}

/**
 * 一枚玉环脱落时：它身上所有锁扣整条消失，锁扣另一端随之松开（邻环可能因此凑齐而连锁脱落）。
 */
function detachRing(prepared: Prepared, state: GameState, i: number): void {
  const list = prepared.adj[i];
  for (let k = 0; k < list.length; k += 1) {
    state.released[i][k] = true;
    const j = list[k].j;
    const back = backIndex(prepared, j, i);
    if (back >= 0) state.released[j][back] = true;
  }
  state.pinReleased[i] = true;
}

/** 第 i 枚玉环是否已经把自己这一侧所有锁扣端都松开、玉簪也松开（可以脱落） */
export function isRingClear(prepared: Prepared, state: GameState, i: number): boolean {
  const ring = prepared.rings[i];
  if (ring.type !== RING_JADE || !state.alive[i]) return false;
  const rel = state.released[i];
  for (let k = 0; k < rel.length; k += 1) {
    if (!rel[k]) return false;
  }
  if (ring.pin >= 0 && !state.pinReleased[i]) return false;
  return true;
}

/**
 * 结算自动脱落：凡是自己这一侧锁扣端全部松开、玉簪已松开的普通玉环立即脱落；
 * 玉环脱落后与它相连的锁扣一并消失并松开邻环那一端，邻环可能因此连锁脱落；
 * 普通玉环清空后主环自动解开。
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
        detachRing(prepared, state, i);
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

/**
 * 转动第 i 枚玉环若干格（steps 正数为顺时针、负数为逆时针，最多实际转 3 格）：
 * 每转 90° 结算一次缺口对准（只松开本环这一端 / 松开玉簪），本环所有锁扣端与玉簪都松开后
 * 不再多转，最后统一结算脱落波次（含连锁）。拖动一格就是 steps = ±1。
 */
export function turn(prepared: Prepared, state: GameState, i: number, steps: number): TurnResult {
  const ring = prepared.rings[i];
  if (!ring || ring.type !== RING_JADE) {
    return { ok: false, reason: ring && ring.type === RING_MAIN ? 'main' : 'invalid' };
  }
  if (!state.alive[i]) return { ok: false, reason: 'gone' };
  const dir: 1 | -1 = steps < 0 ? -1 : 1;
  const count = Math.min(3, Math.abs(Math.trunc(steps)));
  const from = state.gaps[i];
  let pos = from;
  let actual = 0;
  for (let s = 0; s < count; s += 1) {
    pos = (pos + dir + 4) % 4;
    state.gaps[i] = pos;
    state.moves += 1;
    actual += 1;
    unlockAtGap(prepared, state, i);
    if (isRingClear(prepared, state, i)) break;
  }
  const waves = actual > 0 ? resolve(prepared, state) : [];
  return { ok: true, index: i, from, to: pos, steps: actual, dir, waves };
}

/** 转一格（默认顺时针，dir = -1 为逆时针） */
export function rotate(prepared: Prepared, state: GameState, i: number, dir: 1 | -1 = 1): RotateResult {
  const res = turn(prepared, state, i, dir);
  if (!res.ok) return res;
  return { ok: true, index: i, from: res.from, to: res.to, waves: res.waves };
}

/**
 * “消除”道具：直接拿走一枚普通玉环（不增加步数，但会记入已用道具）。
 * 与它相连的锁扣一并整条消失，锁扣另一端随之松开，邻环可能因此连锁脱落。
 */
export function hammer(prepared: Prepared, state: GameState, i: number): HammerResult {
  const ring = prepared.rings[i];
  if (!ring) return { ok: false, reason: 'invalid' };
  if (ring.type === RING_MAIN) return { ok: false, reason: 'main' };
  if (!state.alive[i]) return { ok: false, reason: 'gone' };
  state.alive[i] = false;
  state.boosterUsed += 1;
  detachRing(prepared, state, i);
  const waves: Wave[] = [{ rings: [i], reason: 'hammer' }];
  waves.push(...resolve(prepared, state));
  return { ok: true, index: i, waves };
}

/* ==================== 最优步数求解（森林树形 DP：按边决定谁先脱落并转开缺口） ==================== */

/**
 * 一枚玉环从当前缺口出发、最多转 3 个 90°（正为顺时针、负为逆时针）能到达的方向访问集。
 * 方向访问集用 4 位掩码表示；保留所有不被支配的选项（步数更少且访问集更大的选项支配它）。
 */
function ringOptions(gap: number): PlanOption[] {
  const best = new Map<number, PlanOption>();
  const walk = (pos: number, mask: number, moves: number[]): void => {
    const cost = moves.length;
    const prev = best.get(mask);
    if (!prev || cost < prev.cost) {
      best.set(mask, { mask, cost, endGap: pos, moves: moves.slice() });
    }
    if (cost >= 3) return;
    for (const d of [1, -1]) {
      const next = (pos + d + 4) % 4;
      moves.push(d);
      walk(next, mask | (1 << next), moves);
      moves.pop();
    }
  };
  walk(gap, 1 << gap, []);
  const all = Array.from(best.values());
  return all
    .filter((o) => !all.some((p) => p !== o && p.cost <= o.cost && (p.mask & o.mask) === o.mask))
    .sort((a, b) => a.cost - b.cost || a.mask - b.mask);
}

/**
 * 当前局面的最优方案：
 * - 一枚玉环脱落时，与它相连的锁扣整条消失，锁扣另一端随之松开；
 * - 所以每处锁扣（边）只要先脱落的那一端用自己的缺口转开这一端即可，后脱落的一端会被带松；
 * - 每枚玉环要为自己“先脱落”的每条边转开对应方向（玉簪始终要自己转开），
 *   在环上走一圈（最多 3 格可访问全部方向）覆盖这些方向，代价即步数；
 * - 关卡连线图是森林，用树形 DP 为每条边选先脱落的一端，精确求最少总步数。
 */
function computePlan(prepared: Prepared, state: GameState): Plan {
  const rings = prepared.rings;
  const n = rings.length;
  const taps = new Array<number>(n).fill(0);
  const targets = new Array<number>(n).fill(-1);
  const routes: number[][] = rings.map(() => []);
  const aliveJade = prepared.jadeIds.filter((i) => state.alive[i]);
  const emptyPlan = (): Plan => ({ ok: true, cost: 0, taps, targets, order: [], routes });
  if (!aliveJade.length) return emptyPlan();

  // 每个存活节点（普通玉环 / 主环）的可选方案
  const opts: PlanOption[][] = rings.map(() => []);
  for (const i of aliveJade) {
    const ring = rings[i];
    let list = ringOptions(state.gaps[i]);
    if (ring.pin >= 0 && !state.pinReleased[i]) {
      list = list.filter((o) => (o.mask & (1 << ring.pin)) !== 0);
    }
    if (!list.length) return { ok: false, cost: 0, taps, targets, order: [], routes };
    opts[i] = list;
  }
  for (const i of prepared.mainIds) {
    if (state.alive[i]) opts[i] = [{ mask: 0, cost: 0, endGap: -1, moves: [] }];
  }

  const visited = new Array<boolean>(n).fill(false);
  const chosen: Array<PlanOption | null> = new Array<PlanOption | null>(n).fill(null);
  let total = 0;

  for (let s = 0; s < n; s += 1) {
    if (!state.alive[s] || visited[s]) continue;
    // 取一棵存活树（关卡连线图是森林，去掉脱落节点后仍是森林）
    const order: number[] = [];
    const parent = new Map<number, number>();
    const stack: number[] = [s];
    visited[s] = true;
    parent.set(s, -1);
    while (stack.length) {
      const u = stack.pop() as number;
      order.push(u);
      const list = prepared.adj[u];
      for (let k = 0; k < list.length; k += 1) {
        const v = list[k].j;
        if (!state.alive[v] || visited[v]) continue;
        visited[v] = true;
        parent.set(v, u);
        stack.push(v);
      }
    }
    const children = new Map<number, number[]>();
    order.forEach((u) => children.set(u, []));
    order.forEach((u) => {
      const p = parent.get(u) as number;
      if (p >= 0) (children.get(p) as number[]).push(u);
    });
    const dp = new Map<number, number[]>();
    for (let idx = order.length - 1; idx >= 0; idx -= 1) {
      const u = order[idx];
      const listU = opts[u];
      const costs = new Array<number>(listU.length).fill(0);
      const uAdj = prepared.adj[u];
      for (let oi = 0; oi < listU.length; oi += 1) {
        let sum = listU[oi].cost;
        const kids = children.get(u) as number[];
        for (let c = 0; c < kids.length; c += 1) {
          const v = kids[c];
          const ku = uAdj.findIndex((e) => e.j === v);
          const kv = prepared.adj[v].findIndex((e) => e.j === u);
          const dirUV = uAdj[ku].dir;
          const dirVU = prepared.adj[v][kv].dir;
          const covU = !!state.released[u][ku] || ((listU[oi].mask >> dirUV) & 1) === 1;
          const listV = opts[v];
          const dpV = dp.get(v) as number[];
          let best = Infinity;
          for (let vi = 0; vi < listV.length; vi += 1) {
            const covV = !!state.released[v][kv] || ((listV[vi].mask >> dirVU) & 1) === 1;
            if ((covU || covV) && dpV[vi] < best) best = dpV[vi];
          }
          sum += best;
        }
        costs[oi] = sum;
      }
      dp.set(u, costs);
    }
    const dpRoot = dp.get(s) as number[];
    let rootBest = 0;
    for (let oi = 1; oi < dpRoot.length; oi += 1) {
      if (dpRoot[oi] < dpRoot[rootBest]) rootBest = oi;
    }
    if (!Number.isFinite(dpRoot[rootBest])) {
      return { ok: false, cost: 0, taps, targets, order: [], routes };
    }
    chosen[s] = opts[s][rootBest];
    total += opts[s][rootBest].cost;
    const queue: number[] = [s];
    for (let qi = 0; qi < queue.length; qi += 1) {
      const u = queue[qi];
      const ou = chosen[u] as PlanOption;
      const kids = children.get(u) as number[];
      const uAdj = prepared.adj[u];
      for (let c = 0; c < kids.length; c += 1) {
        const v = kids[c];
        const ku = uAdj.findIndex((e) => e.j === v);
        const kv = prepared.adj[v].findIndex((e) => e.j === u);
        const dirUV = uAdj[ku].dir;
        const dirVU = prepared.adj[v][kv].dir;
        const covU = !!state.released[u][ku] || ((ou.mask >> dirUV) & 1) === 1;
        const listV = opts[v];
        const dpV = dp.get(v) as number[];
        let best = -1;
        for (let vi = 0; vi < listV.length; vi += 1) {
          const covV = !!state.released[v][kv] || ((listV[vi].mask >> dirVU) & 1) === 1;
          if (!covU && !covV) continue;
          if (best < 0 || dpV[vi] < dpV[best]) best = vi;
        }
        if (best < 0) return { ok: false, cost: 0, taps, targets, order: [], routes };
        chosen[v] = listV[best];
        total += listV[best].cost;
        queue.push(v);
      }
    }
  }

  for (const i of aliveJade) {
    const opt = chosen[i];
    if (!opt) return { ok: false, cost: 0, taps, targets, order: [], routes };
    taps[i] = opt.cost;
    if (opt.cost > 0) {
      targets[i] = opt.endGap;
      routes[i] = opt.moves.slice();
    } else {
      targets[i] = state.gaps[i];
      routes[i] = [];
    }
  }
  const order = aliveJade.filter((i) => taps[i] > 0).sort((a, b) => taps[a] - taps[b] || a - b);
  return { ok: true, cost: total, taps, targets, order, routes };
}

/** 当前局面离通关最少还差多少步 */
export function remainingCost(prepared: Prepared, state: GameState): number {
  return computePlan(prepared, state).cost;
}

/** 求解当前局面：返回最少步数与最优方案里每枚玉环的转动次数 */
export function solve(prepared: Prepared, state: GameState): SolvePlan {
  const plan = computePlan(prepared, state);
  return { ok: plan.ok, cost: plan.cost, order: plan.order, targets: plan.targets };
}

/** 第 i 枚玉环在最优方案里还差几次（不需要转或已脱落时返回 null） */
export function ringNeed(prepared: Prepared, state: GameState, i: number): RingNeed | null {
  if (prepared.rings[i].type !== RING_JADE || !state.alive[i]) return null;
  const plan = computePlan(prepared, state);
  const t = plan.taps[i] || 0;
  if (!t) return null;
  const target = plan.targets[i];
  return { index: i, taps: t, dirs: [], lastDir: target >= 0 ? target : (state.gaps[i] + t) % 4 };
}

/** 下一步提示：在最优方案里挑还要转次数最少的玉环，告诉玩家再转几下 */
export function getHint(prepared: Prepared, state: GameState): Hint | null {
  const plan = computePlan(prepared, state);
  if (!plan.ok) return null;
  let best = -1;
  for (const i of prepared.jadeIds) {
    if (!state.alive[i]) continue;
    const t = plan.taps[i] || 0;
    if (t <= 0) continue;
    if (best < 0 || t < (plan.taps[best] || 0) || (t === (plan.taps[best] || 0) && i < best)) best = i;
  }
  if (best < 0) return null;
  return {
    index: best,
    targetGap: plan.targets[best] >= 0 ? plan.targets[best] : (state.gaps[best] + (plan.taps[best] || 0)) % 4,
    taps: plan.taps[best] || 0,
    remainingCost: plan.cost,
    order: plan.order,
  };
}

/** 本关开局的最优步数 */
export function parMoves(prepared: Prepared): number {
  const state = createState(prepared);
  resolve(prepared, state);
  return computePlan(prepared, state).cost;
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
