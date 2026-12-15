// 离线求解器：与线上共用 src/core/rules.ts（经由 core-bundle.mjs 打包后调用）。
// 用法：import { solveLevel } from './solver.mjs'
//       const result = solveLevel(level, { allowBonus: false, timeLimitMs: 15000, nodeLimit: 300000 })
// 输出：是否可解、一条示例解（车 id → 车位 id）、访问节点数、耗时、首步是否均为安全动作。
import { loadCore } from './core-bundle.mjs';

const R = await loadCore('rules');

function keyOf(run) {
  const board = run.board.map((row) => row.map((c) => (c === null ? '.' : c[0])).join('')).join('/');
  const active = run.active.map((c) => `${c.carId}@${c.slotId}:${c.segIndex}:${c.remaining}`).join(',');
  const queue = run.queue.map((c) => c.id).join(',');
  return `${board}|${active}|${queue}`;
}

/**
 * @param {any} level LevelDef
 * @param {{ allowBonus?: boolean, timeLimitMs?: number, nodeLimit?: number }} [opts]
 */
export function solveLevel(level, opts = {}) {
  const allowBonus = opts.allowBonus ?? false;
  const timeLimitMs = opts.timeLimitMs ?? 15000;
  const nodeLimit = opts.nodeLimit ?? 300000;
  const start = Date.now();
  const failed = new Set();
  let nodes = 0;
  let aborted = false;

  // 兼容 bonus：临时构造一个“没有奖励位”或带奖励位的关卡视图
  const solveLevelDef = allowBonus
    ? level
    : { ...level, slots: level.slots.filter((s) => s.kind === 'normal') };

  function legalMoves(run) {
    const front = Math.min(R.frontSize(solveLevelDef), run.queue.length);
    const slots = R.emptySlots(run, solveLevelDef);
    const moves = [];
    for (let i = 0; i < front; i += 1) {
      const car = run.queue[i];
      for (const slot of slots) {
        const res = R.placeCar(run, solveLevelDef, i, slot.id);
        if (!res.ok) continue;
        const picks = res.events.filter((e) => e.type === 'pick').length;
        moves.push({ i, slotId: slot.id, carId: car.id, picks, res });
      }
    }
    moves.sort((a, b) => b.picks - a.picks);
    return moves;
  }

  function initialRun() {
    // 需要真实关卡格子：直接用 solveLevelDef 建局；bonusUnlocked 为 false 时奖励位不可用
    return R.createRun(solveLevelDef, false);
  }

  function dfs(run) {
    if (run.phase === 'win') return [];
    if (run.phase === 'fail') return null;
    if (aborted) return null;
    const key = keyOf(run);
    if (failed.has(key)) return null;
    nodes += 1;
    if (nodes > nodeLimit || ((nodes & 255) === 0 && Date.now() - start > timeLimitMs)) {
      aborted = true;
      return null;
    }
    const moves = legalMoves(run);
    for (const move of moves) {
      const next = move.res;
      if (next.run.phase === 'win') return [`${move.carId}>${move.slotId}:${move.i}`];
      if (next.run.phase === 'fail') continue;
      const rest = dfs(next.run);
      if (aborted) return null;
      if (rest) return [`${move.carId}>${move.slotId}:${move.i}`, ...rest];
    }
    failed.add(key);
    return null;
  }

  const root = initialRun();
  let solution = null;
  let firstMoves = null;
  try {
    solution = dfs(root);
    firstMoves = legalMoves(root);
  } catch (error) {
    aborted = true;
  }

  // 首步安全动作：逐个尝试初始合法动作，能通关的即安全（每个动作独立预算，避免影响主搜索）
  const safeFirstSteps = [];
  if (solution && firstMoves) {
    for (const move of firstMoves) {
      if (move.res.run.phase === 'win') {
        safeFirstSteps.push(move.carId);
        continue;
      }
      if (move.res.run.phase === 'fail') continue;
      const probe = solveFrom(move.res.run, Math.min(nodeLimit, 30000));
      if (probe.solvable) safeFirstSteps.push(move.carId);
    }
  }

  function solveFrom(run, budget) {
    const dead = new Set();
    let used = 0;
    const walk = (cur) => {
      if (cur.phase === 'win') return true;
      const k = keyOf(cur);
      if (dead.has(k)) return false;
      used += 1;
      if (used > budget) return false;
      for (const move of legalMoves(cur)) {
        if (move.res.run.phase === 'win') return true;
        if (move.res.run.phase === 'fail') continue;
        if (walk(move.res.run)) return true;
      }
      dead.add(k);
      return false;
    };
    return { solvable: walk(run) };
  }

  return {
    solvable: Boolean(solution),
    solution,
    nodes,
    ms: Date.now() - start,
    aborted,
    legalFirstMoves: firstMoves ? firstMoves.length : 0,
    safeFirstSteps,
    firstMoves: firstMoves ? firstMoves.map((m) => `${m.carId}>${m.slotId}:${m.picks}`) : [],
  };
}

/** 复现一条解（用于回归：按车 id + 车位 id 重放，返回最终 phase 与剩余人数） */
export function replay(level, solution) {
  let run = R.createRun(level, false);
  for (const step of solution) {
    const [carAndSlot] = step.split(':');
    const [carId, slotId] = carAndSlot.split('>');
    const idx = run.queue.findIndex((c) => c.id === carId);
    if (idx < 0) throw new Error(`车 ${carId} 不在队列中`);
    const res = R.placeCar(run, level, idx, slotId);
    if (!res.ok) throw new Error(`无效操作 ${step}: ${res.reason}`);
    run = res.run;
  }
  return { phase: run.phase, remaining: R.countPersons(run.board) };
}
