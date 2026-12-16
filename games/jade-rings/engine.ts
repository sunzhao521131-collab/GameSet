/**
 * 玉环解扣核心规则（纯逻辑，不依赖 DOM，可在浏览器与 Node 中复用）。
 *
 * 规则（双锁扣夹在相邻两枚玉环的环身上，任一端把缺口转过去就整条解开）：
 * 1. 普通玉环有一个 90° 缺口，每点一次顺时针转 90°（缺口方向 0 北 1 东 2 南 3 西）。
 * 2. 银色双锁扣夹在相邻两枚玉环的环身上：哪一端的玉环把缺口转到锁扣所在方向，
 *    整条锁扣立即解开、从盘上消失（两端一起算解开）。开局缺口就已经朝向某处锁扣 /
 *    玉簪的，开局即算解开（`createState` 先按初始缺口结算一遍）。
 * 3. 玉簪按在某一枚玉环的某个方向：缺口转到簪头方向，玉簪即松开、消失。
 * 4. 一枚普通玉环身上的锁扣全部解开、玉簪也松开后，它才会自己脱落。
 *    玉环脱落不会带走别的锁扣——它身上的锁扣在脱落前就已经全部解开了。
 * 5. 红色主环没有缺口、不能转动（连向主环的锁扣只能由玉环这一端把缺口转过去解开）；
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
  /** released[i][k]：第 i 枚玉环 adj[i][k] 这处锁扣是否已解开（解开时两端一起置 true，含主环端） */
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

/** 一枚玉环在最优方案里还要点几次（已脱落或不需要再转时为 null） */
export interface RingNeed {
  index: number;
  taps: number;
  dirs: number[];
  lastDir: number;
}

interface PlanEdge {
  u: number;
  v: number;
  du: number;
  dv: number;
}

interface Plan {
  ok: boolean;
  cost: number;
  taps: number[];
  targets: number[];
  order: number[];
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
  // 开局缺口就已经朝向某处锁扣 / 玉簪的，按“缺口在锁扣上即解开”直接算已解开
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

/** 把第 i 枚玉环第 k 处锁扣整条解开（两端一起标记为已解开） */
function markLockGone(prepared: Prepared, state: GameState, i: number, k: number): void {
  if (!state.released[i][k]) state.released[i][k] = true;
  const j = prepared.adj[i][k].j;
  const back = backIndex(prepared, j, i);
  if (back >= 0 && !state.released[j][back]) state.released[j][back] = true;
}

/** 转动第 i 枚玉环后：缺口转到锁扣方向就整条解开，转到簪头方向玉簪就松开 */
function unlockAtGap(prepared: Prepared, state: GameState, i: number): void {
  const ring = prepared.rings[i];
  if (ring.type !== RING_JADE) return;
  const gap = state.gaps[i];
  const list = prepared.adj[i];
  for (let k = 0; k < list.length; k += 1) {
    if (list[k].dir === gap && !state.released[i][k]) markLockGone(prepared, state, i, k);
  }
  if (ring.pin >= 0 && ring.pin === gap) state.pinReleased[i] = true;
}

/** 第 i 枚玉环第 k 处锁扣是否已经解开 */
export function lockGone(prepared: Prepared, state: GameState, i: number, k: number): boolean {
  if (prepared.rings[i].type !== RING_JADE) return true;
  return !!state.released[i][k];
}

/** 第 i 枚玉环身上的锁扣是否全部解开、玉簪也已松开（可以脱落） */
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
 * 结算自动脱落：凡是身上锁扣已全部解开、玉簪已松开的普通玉环立即脱落；
 * 普通玉环清空后主环自动解开。一枚玉环脱落不会影响别的锁扣（它身上的锁扣早已全部解开）。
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
  unlockAtGap(prepared, state, i);
  const waves = resolve(prepared, state);
  return { ok: true, index: i, from, to, waves };
}

/**
 * “消除”道具：直接拿走一枚普通玉环（不增加步数，但会记入已用道具）。
 * 压在它身上的锁扣一并拆掉，锁扣另一端的玉环因此少一处锁扣，可能跟着脱落。
 */
export function hammer(prepared: Prepared, state: GameState, i: number): HammerResult {
  const ring = prepared.rings[i];
  if (!ring) return { ok: false, reason: 'invalid' };
  if (ring.type === RING_MAIN) return { ok: false, reason: 'main' };
  if (!state.alive[i]) return { ok: false, reason: 'gone' };
  state.alive[i] = false;
  state.boosterUsed += 1;
  const list = prepared.adj[i];
  for (let k = 0; k < list.length; k += 1) markLockGone(prepared, state, i, k);
  state.pinReleased[i] = true;
  const waves: Wave[] = [{ rings: [i], reason: 'hammer' }];
  waves.push(...resolve(prepared, state));
  return { ok: true, index: i, waves };
}

/* ============================ 最优步数求解（树形 DP） ============================ */

/** 从缺口 from 顺时针转到方向 to 需要点几下（已经朝向它则不需要再转） */
function cycDist(from: number, to: number): number {
  return (to - from + 4) % 4;
}

interface ForestResult {
  ok: boolean;
  cost: number;
  chosen: Map<number, number>;
}

function solveForest(
  nodes: number[],
  treeEdges: PlanEdge[],
  lb: Map<number, number>,
): ForestResult {
  const INF = 1e9;
  const adj = new Map<number, { to: number; e: PlanEdge; fromU: boolean }[]>();
  nodes.forEach((n) => adj.set(n, []));
  treeEdges.forEach((e) => {
    adj.get(e.u)!.push({ to: e.v, e, fromU: true });
    adj.get(e.v)!.push({ to: e.u, e, fromU: false });
  });
  const dp = new Map<number, number[]>();
  const parent = new Map<number, { p: number; aParent: number; aChild: number }>();
  const children = new Map<number, number[]>();
  nodes.forEach((n) => children.set(n, []));
  const roots: number[] = [];
  const visited = new Set<number>();
  const order: number[] = [];

  for (const start of nodes) {
    if (visited.has(start)) continue;
    roots.push(start);
    visited.add(start);
    const stack = [start];
    while (stack.length) {
      const u = stack.pop()!;
      order.push(u);
      for (const info of adj.get(u)!) {
        if (visited.has(info.to)) continue;
        visited.add(info.to);
        const e = info.e;
        const aParent = info.fromU ? e.du : e.dv;
        const aChild = info.fromU ? e.dv : e.du;
        parent.set(info.to, { p: u, aParent, aChild });
        children.get(u)!.push(info.to);
        stack.push(info.to);
      }
    }
  }

  // 自底向上求 dp[u][t]
  for (let oi = order.length - 1; oi >= 0; oi -= 1) {
    const u = order[oi];
    const arr = [0, 0, 0, 0, 0];
    const lower = lb.get(u) || 0;
    for (let t = 0; t < 5; t += 1) arr[t] = t >= lower ? t : INF;
    for (const c of children.get(u)!) {
      const pc = parent.get(c)!;
      const cd = dp.get(c)!;
      for (let tu = 0; tu < 5; tu += 1) {
        if (arr[tu] >= INF) continue;
        let best = INF;
        for (let tc = 0; tc < 5; tc += 1) {
          if (cd[tc] >= INF) continue;
          if (tu >= pc.aParent || tc >= pc.aChild) best = Math.min(best, cd[tc]);
        }
        if (best >= INF) arr[tu] = INF;
        else arr[tu] += best;
      }
    }
    dp.set(u, arr);
  }

  // 自顶向下还原每枚玉环的 taps
  const chosen = new Map<number, number>();
  let total = 0;
  let ok = true;
  for (const r of roots) {
    const rd = dp.get(r)!;
    let bt = -1;
    let bc = INF;
    for (let t = 0; t < 5; t += 1) {
      if (rd[t] < bc) {
        bc = rd[t];
        bt = t;
      }
    }
    if (bt < 0 || bc >= INF) {
      ok = false;
      break;
    }
    chosen.set(r, bt);
    total += bc;
    const stack = [r];
    while (stack.length) {
      const u = stack.pop()!;
      const tu = chosen.get(u)!;
      for (const c of children.get(u)!) {
        const pc = parent.get(c)!;
        const cd = dp.get(c)!;
        let btc = -1;
        let bcc = INF;
        for (let tc = 0; tc < 5; tc += 1) {
          if (cd[tc] >= INF) continue;
          if (!(tu >= pc.aParent || tc >= pc.aChild)) continue;
          if (cd[tc] < bcc) {
            bcc = cd[tc];
            btc = tc;
          }
        }
        if (btc < 0) {
          ok = false;
          break;
        }
        chosen.set(c, btc);
        stack.push(c);
      }
      if (!ok) break;
    }
    if (!ok) break;
  }
  return { ok, cost: total, chosen };
}

/**
 * 当前局面的最优方案：对每枚存活普通玉环选一个转动次数 t（0..4，最多转满一圈），
 * 使每处还没解开的锁扣「某一端的转动次数足以把缺口转到它」、每支玉簪也被转到，
 * 并让所有玉环的转动次数之和最小。关卡锁扣图都是树 / 森林，用树形 DP 精确求解；
 * 若出现环（额外边），枚举额外边由哪一端负责再跑森林 DP。
 */
function computePlan(prepared: Prepared, state: GameState): Plan {
  const rings = prepared.rings;
  const taps = new Array<number>(rings.length).fill(0);
  const targets = new Array<number>(rings.length).fill(-1);
  const aliveJade: number[] = prepared.jadeIds.filter((i) => state.alive[i]);
  if (!aliveJade.length) {
    return { ok: true, cost: 0, taps, targets, order: [] };
  }
  const lower = new Map<number, number>();
  aliveJade.forEach((i) => lower.set(i, 0));
  const edges: PlanEdge[] = [];

  for (const i of aliveJade) {
    const ring = rings[i];
    const gap = state.gaps[i];
    let lb = 0;
    if (ring.pin >= 0 && !state.pinReleased[i]) lb = Math.max(lb, cycDist(gap, ring.pin));
    const list = prepared.adj[i];
    for (let k = 0; k < list.length; k += 1) {
      if (state.released[i][k]) continue;
      const j = list[k].j;
      const du = cycDist(gap, list[k].dir);
      if (rings[j].type !== RING_JADE || !state.alive[j]) {
        // 连向主环（或已不在盘的邻环）：只能由玉环这一端把缺口转过去
        lb = Math.max(lb, du);
      } else if (j > i) {
        const back = backIndex(prepared, j, i);
        const dv = back >= 0 ? cycDist(state.gaps[j], prepared.adj[j][back].dir) : du;
        edges.push({ u: i, v: j, du, dv });
      }
    }
    lower.set(i, lb);
  }

  // 用并查集取生成森林，剩下的边作为额外边
  const dsu = new Map<number, number>();
  const find = (x: number): number => {
    let r = x;
    while (dsu.get(r) !== r) r = dsu.get(r)!;
    while (dsu.get(x) !== r) {
      const nx = dsu.get(x)!;
      dsu.set(x, r);
      x = nx;
    }
    return r;
  };
  aliveJade.forEach((i) => dsu.set(i, i));
  const treeEdges: PlanEdge[] = [];
  const extraEdges: PlanEdge[] = [];
  for (const e of edges) {
    const ru = find(e.u);
    const rv = find(e.v);
    if (ru !== rv) {
      dsu.set(ru, rv);
      treeEdges.push(e);
    } else {
      extraEdges.push(e);
    }
  }

  let best: { cost: number; chosen: Map<number, number> } | null = null;
  const tryAssignment = (extras: PlanEdge[], idx: number, lb: Map<number, number>): void => {
    if (idx >= extras.length) {
      const res = solveForest(aliveJade, treeEdges, lb);
      if (res.ok && (!best || res.cost < best.cost)) best = { cost: res.cost, chosen: res.chosen };
      return;
    }
    const e = extras[idx];
    // 分支一：由 u 负责把缺口转到 v（u 至少 du 下）
    const lb1 = new Map(lb);
    lb1.set(e.u, Math.max(lb1.get(e.u) || 0, e.du));
    tryAssignment(extras, idx + 1, lb1);
    // 分支二：由 v 负责（v 至少 dv 下）
    const lb2 = new Map(lb);
    lb2.set(e.v, Math.max(lb2.get(e.v) || 0, e.dv));
    tryAssignment(extras, idx + 1, lb2);
  };
  if (extraEdges.length <= 14) {
    tryAssignment(extraEdges, 0, lower);
  } else {
    // 极端情况（当前关卡不存在）：额外边两端都要求转满，保证有解
    const lb = new Map(lower);
    extraEdges.forEach((e) => {
      lb.set(e.u, Math.max(lb.get(e.u) || 0, e.du));
      lb.set(e.v, Math.max(lb.get(e.v) || 0, e.dv));
    });
    const res = solveForest(aliveJade, treeEdges, lb);
    if (res.ok) best = { cost: res.cost, chosen: res.chosen };
  }
  if (!best) return { ok: false, cost: 0, taps, targets, order: [] };

  const solvedBest: { cost: number; chosen: Map<number, number> } = best;
  aliveJade.forEach((i) => {
    const t = solvedBest.chosen.get(i) || 0;
    taps[i] = t;
    targets[i] = t > 0 ? (state.gaps[i] + t) % 4 : state.gaps[i];
  });
  const order = aliveJade
    .filter((i) => taps[i] > 0)
    .sort((a, b) => taps[a] - taps[b] || a - b);
  return { ok: true, cost: solvedBest.cost, taps, targets, order };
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
  return { index: i, taps: t, dirs: [], lastDir: (state.gaps[i] + t) % 4 };
}

/** 下一步提示：在最优方案里挑还要点次数最少的玉环，告诉玩家再点几下 */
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
    targetGap: (state.gaps[best] + (plan.taps[best] || 0)) % 4,
    taps: plan.taps[best] || 0,
    remainingCost: plan.cost,
    order: plan.order,
  };
}

/** 本关开局的最优步数 */
export function parMoves(prepared: Prepared): number {
  return computePlan(prepared, createState(prepared)).cost;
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
