/**
 * 玉环解扣核心规则（纯逻辑，不依赖 DOM，可在浏览器与 Node 中复用）。
 *
 * 规则：
 * 1. 普通玉环有一个 90° 缺口，每点一次顺时针转 90°（缺口方向 0 北 1 东 2 南 3 西）。
 * 2. 银色双锁扣位于相邻两环之间：只要锁扣还压在玉环身上（缺口没对准它），它就算一个“牵挂”。
 * 3. 玉簪是单环固定机关：缺口没有对准簪头时，也算一个“牵挂”。
 * 4. 一个普通玉环没有任何牵挂时立即脱落；玉环脱落后，只连着它的锁扣随之消失。
 * 5. 红色主环不能转动、不会中途脱落；所有普通玉环清空后，主环自动解开。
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
  moves: number;
  boosterUsed: number;
}

export interface Holder {
  type: 'buckle' | 'pin';
  with?: number;
  dir: number;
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

export function createState(prepared: Prepared): GameState {
  return {
    gaps: prepared.rings.map((ring) => (ring.type === RING_JADE ? ring.gap : -1)),
    alive: prepared.rings.map(() => true),
    moves: 0,
    boosterUsed: 0,
  };
}

export function cloneState(state: GameState): GameState {
  return {
    gaps: state.gaps.slice(),
    alive: state.alive.slice(),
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

/** 返回当前还“牵挂”着第 i 枚玉环的机关列表 */
export function getHolders(prepared: Prepared, state: GameState, i: number): Holder[] {
  const holders: Holder[] = [];
  const ring = prepared.rings[i];
  if (!state.alive[i] || ring.type !== RING_JADE) return holders;
  const gap = state.gaps[i];
  const list = prepared.adj[i];
  for (let k = 0; k < list.length; k += 1) {
    const edge = list[k];
    if (!state.alive[edge.j]) continue;
    if (edge.dir !== gap) {
      holders.push({ type: 'buckle', with: edge.j, dir: edge.dir });
    }
  }
  if (ring.pin >= 0 && ring.pin !== gap) {
    holders.push({ type: 'pin', dir: ring.pin });
  }
  return holders;
}

export function holderCount(prepared: Prepared, state: GameState, i: number): number {
  return getHolders(prepared, state, i).length;
}

/**
 * 结算自动脱落链：先同时清掉所有无牵挂的普通玉环；普通玉环清空后主环自动解开。
 * 返回新增的波次。
 */
export function resolve(prepared: Prepared, state: GameState): Wave[] {
  const waves: Wave[] = [];
  let guard = 0;
  while (guard < 64) {
    guard += 1;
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
      break;
    }
    const free: number[] = [];
    for (let k = 0; k < prepared.jadeIds.length; k += 1) {
      const i = prepared.jadeIds[k];
      if (state.alive[i] && holderCount(prepared, state, i) === 0) free.push(i);
    }
    if (!free.length) break;
    free.forEach((i) => {
      state.alive[i] = false;
    });
    waves.push({ rings: free, reason: 'free' });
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
  const waves = resolve(prepared, state);
  return { ok: true, index: i, from, to, waves };
}

/** “消除”道具：直接拿走一枚普通玉环（不增加步数，但会记入已用道具） */
export function hammer(prepared: Prepared, state: GameState, i: number): HammerResult {
  const ring = prepared.rings[i];
  if (!ring) return { ok: false, reason: 'invalid' };
  if (ring.type === RING_MAIN) return { ok: false, reason: 'main' };
  if (!state.alive[i]) return { ok: false, reason: 'gone' };
  state.alive[i] = false;
  state.boosterUsed += 1;
  const waves: Wave[] = [{ rings: [i], reason: 'hammer' }];
  waves.push(...resolve(prepared, state));
  return { ok: true, index: i, waves };
}

/**
 * 精确求解（当前存活局面）。
 * 玉环之间的锁扣图必须是一片森林（题目生成时保证）；主环相当于永久父节点。
 * 对每棵树枚举根，根是最后被解开的环；每个非根环的缺口最终要对准父节点方向。
 * 返回 { ok, cost, order, targets }，order 为从叶到根的解环顺序。
 */
export function solve(prepared: Prepared, gaps: number[], alive: boolean[]): SolvePlan {
  const nodes = prepared.jadeIds.filter((i) => alive[i]);
  if (!nodes.length) return { ok: true, cost: 0, order: [], targets: [] };
  const isAliveJade = (i: number): boolean => prepared.rings[i].type === RING_JADE && !!alive[i];
  const targets = new Array<number>(prepared.rings.length).fill(-1);
  const order: number[] = [];
  const visited = new Array<boolean>(prepared.rings.length).fill(false);
  let totalCost = 0;

  for (let s = 0; s < nodes.length; s += 1) {
    const start = nodes[s];
    if (visited[start]) continue;

    // 收集当前连通分量
    const comp: number[] = [];
    const queue = [start];
    visited[start] = true;
    for (let qi = 0; qi < queue.length; qi += 1) {
      const u = queue[qi];
      comp.push(u);
      const list = prepared.adj[u];
      for (let k = 0; k < list.length; k += 1) {
        const v = list[k].j;
        if (isAliveJade(v) && !visited[v]) {
          visited[v] = true;
          queue.push(v);
        }
      }
    }
    comp.sort((a, b) => a - b);

    // 校验是树：分量内部边数 = 点数 - 1
    let edgeTwice = 0;
    const mainLink: Record<number, number[]> = {};
    for (let ci = 0; ci < comp.length; ci += 1) {
      const u = comp[ci];
      const list = prepared.adj[u];
      for (let k = 0; k < list.length; k += 1) {
        const v = list[k].j;
        if (isAliveJade(v)) edgeTwice += 1;
        else if (alive[v] && prepared.rings[v].type === RING_MAIN) {
          if (!mainLink[u]) mainLink[u] = [];
          mainLink[u].push(list[k].dir);
        }
      }
    }
    const edgeCount = edgeTwice / 2;
    if (edgeCount !== comp.length - 1) {
      return { ok: false, cost: Infinity, order: [], targets: [], error: 'cycle' };
    }

    // 与主环相连的点：每个分量至多一个，否则总会有两处永久牵挂
    const anchorNodes = comp.filter((u) => mainLink[u] && mainLink[u].length);
    let forcedRoot = -1;
    let forcedRootDir = -1;
    if (anchorNodes.length > 1) {
      return { ok: false, cost: Infinity, order: [], targets: [], error: 'multi-main' };
    }
    if (anchorNodes.length === 1) {
      const u = anchorNodes[0];
      if (mainLink[u].length > 1) {
        return { ok: false, cost: Infinity, order: [], targets: [], error: 'multi-main' };
      }
      forcedRoot = u;
      forcedRootDir = mainLink[u][0];
    }

    const roots = forcedRoot >= 0 ? [forcedRoot] : comp;
    let best: { cost: number; root: number; order: number[]; targets: Record<number, number> } | null = null;

    for (let ri = 0; ri < roots.length; ri += 1) {
      const root = roots[ri];
      const parentDir: Record<number, number> = {};
      const bfs = [root];
      const seen: Record<number, boolean> = {};
      seen[root] = true;
      for (let qi = 0; qi < bfs.length; qi += 1) {
        const u = bfs[qi];
        const list = prepared.adj[u];
        for (let k = 0; k < list.length; k += 1) {
          const v = list[k].j;
          if (!isAliveJade(v) || seen[v]) continue;
          seen[v] = true;
          parentDir[v] = (list[k].dir + 2) % 4; // 子环指向父环的方向
          bfs.push(v);
        }
      }
      if (bfs.length !== comp.length) continue;

      let valid = true;
      let cost = 0;
      const localTargets: Record<number, number> = {};
      for (let ci = 0; ci < comp.length; ci += 1) {
        const u = comp[ci];
        const pin = prepared.rings[u].pin;
        let target = -1;
        if (u === root) {
          if (forcedRoot >= 0) {
            target = forcedRootDir;
            if (pin >= 0 && pin !== target) {
              valid = false;
              break;
            }
          } else if (pin >= 0) {
            target = pin;
          } else {
            target = -1; // 树根没有玉簪，最后会因无牵挂自动脱落
          }
        } else {
          target = parentDir[u];
          if (pin >= 0 && pin !== target) {
            valid = false;
            break;
          }
        }
        localTargets[u] = target;
        if (target >= 0) {
          cost += (target - gaps[u] + 4) % 4;
        }
      }
      if (!valid) continue;
      const candidate = {
        cost,
        root,
        order: bfs.slice().reverse(),
        targets: localTargets,
      };
      if (
        !best ||
        candidate.cost < best.cost ||
        (candidate.cost === best.cost && candidate.root < best.root)
      ) {
        best = candidate;
      }
    }

    if (!best) {
      return { ok: false, cost: Infinity, order: [], targets: [], error: 'blocked' };
    }
    const chosen = best;
    totalCost += chosen.cost;
    for (let ci = 0; ci < comp.length; ci += 1) {
      const u = comp[ci];
      targets[u] = chosen.targets[u];
    }
    for (let oi = 0; oi < chosen.order.length; oi += 1) {
      order.push(chosen.order[oi]);
    }
  }

  return { ok: true, cost: totalCost, order, targets };
}

/** 下一步提示：返回应当点击的普通玉环 */
export function getHint(prepared: Prepared, state: GameState): Hint | null {
  const plan = solve(prepared, state.gaps, state.alive);
  if (!plan.ok || plan.cost <= 0) return null;
  for (let k = 0; k < plan.order.length; k += 1) {
    const i = plan.order[k];
    if (!state.alive[i]) continue;
    const target = plan.targets[i];
    if (target < 0) continue;
    const taps = (target - state.gaps[i] + 4) % 4;
    if (taps > 0) {
      return {
        index: i,
        targetGap: target,
        taps,
        remainingCost: plan.cost,
        order: plan.order,
      };
    }
  }
  return null;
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
