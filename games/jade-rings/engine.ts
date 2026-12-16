/**
 * 玉环解扣核心规则（纯逻辑，不依赖 DOM，可在浏览器与 Node 中复用）。
 *
 * 规则（双锁扣夹在相邻两枚玉环的环身上，任一端把缺口转过去就整条解开）：
 * 1. 普通玉环有一个 90° 缺口，每次顺时针或逆时针转 90° 记 1 步（缺口方向 0 北 1 东 2 南 3 西）；
 *    界面上按住玉环拖动，松手吸附到最近的 90°，拖动方向决定转向。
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

/**
 * 转动第 i 枚玉环若干格（steps 正数为顺时针、负数为逆时针，最多实际转 3 格）：
 * 每转 90° 结算一次缺口对准（锁扣整条解开 / 玉簪松开），玉环身上锁扣全部解开后不再多转，
 * 最后统一结算一次脱落波次。拖动一格就是 steps = ±1。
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

/* ============================ 最优步数求解（森林 DP + 访问集） ============================ */

/**
 * 一枚玉环从当前缺口出发、最多转 3 个 90°（正为顺时针、负为逆时针）能到达的访问集。
 * 方向访问集用 4 位掩码表示；只保留不被别的选项支配的（访问更多方向且步数不多于它）。
 */
function ringOptions(gap: number): PlanOption[] {
  const best = new Map<number, PlanOption>();
  const walk = (pos: number, mask: number, moves: number[]): void => {
    const prev = best.get(mask);
    if (!prev || moves.length < prev.cost) {
      best.set(mask, { mask, cost: moves.length, endGap: pos, moves: moves.slice() });
    }
    if (moves.length >= 3) return;
    for (const d of [1, -1]) {
      const next = (pos + d + 4) % 4;
      moves.push(d);
      walk(next, mask | (1 << next), moves);
      moves.pop();
    }
  };
  walk(gap, 1 << gap, []);
  const all = Array.from(best.values());
  return all.filter(
    (o) => !all.some((p) => p !== o && p.cost <= o.cost && (p.mask & o.mask) === o.mask),
  );
}

interface ForestResult {
  ok: boolean;
  cost: number;
  chosen: Map<number, PlanOption>;
}

/**
 * 在锁扣生成森林上做 DP：每个节点选一个转动方案（访问方向掩码 + 步数），
 * 树边 (u, v) 要求「u 访问 du 方向，或 v 访问 dv 方向」；forced[u] 为节点必须访问的方向位。
 */
function solveForest(
  nodes: number[],
  treeEdges: PlanEdge[],
  optionsByNode: Map<number, PlanOption[]>,
  forced: Map<number, number>,
): ForestResult {
  const INF = 1e9;
  const adj = new Map<number, { to: number; reqHere: number; reqThere: number }[]>();
  nodes.forEach((n) => adj.set(n, []));
  treeEdges.forEach((e) => {
    adj.get(e.u)!.push({ to: e.v, reqHere: e.du, reqThere: e.dv });
    adj.get(e.v)!.push({ to: e.u, reqHere: e.dv, reqThere: e.du });
  });
  const roots: number[] = [];
  const children = new Map<number, { v: number; reqParent: number; reqChild: number }[]>();
  nodes.forEach((n) => children.set(n, []));
  const order: number[] = [];
  const visited = new Set<number>();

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
        children.get(u)!.push({ v: info.to, reqParent: info.reqHere, reqChild: info.reqThere });
        stack.push(info.to);
      }
    }
  }

  // 自底向上：dp[u][o] = 选第 o 个方案时，u 为根的子树的方案总步数
  const dp = new Map<number, number[]>();
  for (let oi = order.length - 1; oi >= 0; oi -= 1) {
    const u = order[oi];
    const opts = optionsByNode.get(u)!;
    const need = forced.get(u) || 0;
    const arr = new Array<number>(opts.length).fill(INF);
    for (let a = 0; a < opts.length; a += 1) {
      const opt = opts[a];
      if ((opt.mask & need) !== need) continue;
      let cost = opt.cost;
      let ok = true;
      for (const ch of children.get(u)!) {
        const cd = dp.get(ch.v)!;
        const copts = optionsByNode.get(ch.v)!;
        let best = INF;
        for (let b = 0; b < copts.length; b += 1) {
          if (cd[b] >= INF) continue;
          const edgeOk =
            (opt.mask & (1 << ch.reqParent)) !== 0 || (copts[b].mask & (1 << ch.reqChild)) !== 0;
          if (edgeOk && cd[b] < best) best = cd[b];
        }
        if (best >= INF) {
          ok = false;
          break;
        }
        cost += best;
      }
      if (ok) arr[a] = cost;
    }
    dp.set(u, arr);
  }

  // 自顶向下还原每枚玉环选中的方案
  const chosen = new Map<number, PlanOption>();
  let total = 0;
  let ok = true;
  for (const r of roots) {
    const opts = optionsByNode.get(r)!;
    const rd = dp.get(r)!;
    let bi = -1;
    let bc = INF;
    for (let a = 0; a < opts.length; a += 1) {
      if (rd[a] < bc) {
        bc = rd[a];
        bi = a;
      }
    }
    if (bi < 0 || bc >= INF) {
      ok = false;
      break;
    }
    total += bc;
    chosen.set(r, opts[bi]);
    const stack = [r];
    while (stack.length && ok) {
      const u = stack.pop()!;
      const pu = chosen.get(u)!;
      for (const ch of children.get(u)!) {
        const copts = optionsByNode.get(ch.v)!;
        const cd = dp.get(ch.v)!;
        let bj = -1;
        let bcost = INF;
        for (let b = 0; b < copts.length; b += 1) {
          if (cd[b] >= INF) continue;
          const edgeOk =
            (pu.mask & (1 << ch.reqParent)) !== 0 || (copts[b].mask & (1 << ch.reqChild)) !== 0;
          if (edgeOk && cd[b] < bcost) {
            bcost = cd[b];
            bj = b;
          }
        }
        if (bj < 0) {
          ok = false;
          break;
        }
        chosen.set(ch.v, copts[bj]);
        stack.push(ch.v);
      }
    }
    if (!ok) break;
  }
  return { ok, cost: total, chosen };
}

/**
 * 当前局面的最优方案：每枚存活普通玉环的缺口可以顺 / 逆时针转若干格（最多 3 格覆盖全部四向），
 * 每处还没解开的锁扣要由某一端把缺口转到它、每支玉簪也要转到；
 * 求所有玉环转动步数之和最小。锁扣图是森林时用树形 DP 精确求解；有额外边时枚举由哪一端负责。
 */
function computePlan(prepared: Prepared, state: GameState): Plan {
  const rings = prepared.rings;
  const taps = new Array<number>(rings.length).fill(0);
  const targets = new Array<number>(rings.length).fill(-1);
  const routes: number[][] = rings.map(() => []);
  const aliveJade: number[] = prepared.jadeIds.filter((i) => state.alive[i]);
  if (!aliveJade.length) {
    return { ok: true, cost: 0, taps, targets, order: [], routes };
  }
  const forced = new Map<number, number>();
  const optionsByNode = new Map<number, PlanOption[]>();
  aliveJade.forEach((i) => {
    forced.set(i, 0);
    optionsByNode.set(i, ringOptions(state.gaps[i]));
  });
  const edges: PlanEdge[] = [];

  for (const i of aliveJade) {
    const ring = rings[i];
    if (ring.pin >= 0 && !state.pinReleased[i]) {
      forced.set(i, (forced.get(i) || 0) | (1 << ring.pin));
    }
    const list = prepared.adj[i];
    for (let k = 0; k < list.length; k += 1) {
      if (state.released[i][k]) continue;
      const e = list[k];
      const j = e.j;
      if (rings[j].type !== RING_JADE || !state.alive[j]) {
        // 连向主环（或已不在盘的邻环）：只能由玉环这一端把缺口转过去
        forced.set(i, (forced.get(i) || 0) | (1 << e.dir));
      } else if (j > i) {
        const back = backIndex(prepared, j, i);
        const dj = back >= 0 ? prepared.adj[j][back].dir : e.dir;
        edges.push({ u: i, v: j, du: e.dir, dv: dj });
      }
    }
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

  let best: ForestResult | null = null;
  const tryAssignment = (idx: number, force: Map<number, number>): void => {
    if (idx >= extraEdges.length) {
      const res = solveForest(aliveJade, treeEdges, optionsByNode, force);
      if (res.ok && (!best || res.cost < best.cost)) best = res;
      return;
    }
    const e = extraEdges[idx];
    const f1 = new Map(force);
    f1.set(e.u, (f1.get(e.u) || 0) | (1 << e.du));
    tryAssignment(idx + 1, f1);
    const f2 = new Map(force);
    f2.set(e.v, (f2.get(e.v) || 0) | (1 << e.dv));
    tryAssignment(idx + 1, f2);
  };
  if (extraEdges.length <= 14) {
    tryAssignment(0, forced);
  } else {
    // 极端情况（当前关卡不存在）：额外边两端都要求转到，保证有解
    const f = new Map(forced);
    extraEdges.forEach((e) => {
      f.set(e.u, (f.get(e.u) || 0) | (1 << e.du));
      f.set(e.v, (f.get(e.v) || 0) | (1 << e.dv));
    });
    const res = solveForest(aliveJade, treeEdges, optionsByNode, f);
    if (res.ok) best = res;
  }
  if (!best) return { ok: false, cost: 0, taps, targets, order: [], routes };

  const solved: ForestResult = best;
  aliveJade.forEach((i) => {
    const opt = solved.chosen.get(i);
    if (!opt) return;
    taps[i] = opt.cost;
    targets[i] = opt.endGap;
    routes[i] = opt.moves.slice();
  });
  const order = aliveJade
    .filter((i) => taps[i] > 0)
    .sort((a, b) => taps[a] - taps[b] || a - b);
  return { ok: true, cost: solved.cost, taps, targets, order, routes };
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
