import { nextRng, normalizeSeed, shuffled } from './rng';
import type {
  ActiveCar,
  CarDef,
  CellPoint,
  ColorId,
  FailReason,
  GameEvent,
  LevelDef,
  RunSnapshot,
  RunState,
  SlotDef,
} from './types';

/**
 * 纯函数规则内核（GDD 3.3–3.10 / R-01..R-11）。
 * 不依赖 three.js / DOM，浏览器与 authoring 离线工具共用同一份实现。
 */

const DIRS4: readonly [number, number][] = [
  [0, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
];

/** 前排可选车辆数（默认 4）；也是车队并排显示的列数上限 */
export function frontSize(level: LevelDef): number {
  return level.options?.frontSize ?? 4;
}

function clampFront(front: number, len: number): number {
  if (!Number.isFinite(front)) return Math.min(4, len);
  return Math.max(0, Math.min(Math.floor(front), len));
}

/**
 * 某辆车的车道（列）序号。开局按行优先分配、刷新时重新分配，之后随车不变（固定车道）；
 * 关卡数据 / 离线工具手工拼的队列没有记录车道时，退回“按行优先补分”的结果。
 */
function laneOfCar(car: CarDef | undefined, index: number, queue: readonly CarDef[], front: number): number {
  if (car && car.lane !== undefined) return car.lane;
  return queue.length ? index % clampFront(front, queue.length) : 0;
}

/** 车道（列）数：有车道记录时取最大序号 + 1（空列也占位），否则 min(frontSize, 队列长度) */
function columnCount(queue: readonly CarDef[], front: number): number {
  let cols = 0;
  for (const car of queue) if (car.lane !== undefined) cols = Math.max(cols, car.lane + 1);
  return cols > 0 ? cols : clampFront(front, queue.length);
}

/**
 * 车队分列（竖向车道，固定车道）：每辆车按自己记录的 lane 归列，同列可以混有多种颜色。
 * 返回每列的队列下标数组（列内按队列顺序，最前一辆在前）；某列车全部驶离后保留为空数组，
 * 其余列的位置与宽度不变，不会被别列车补位或重新居中。
 */
export function queueColumns(queue: readonly CarDef[], front = 4): number[][] {
  const out: number[][] = Array.from({ length: columnCount(queue, front) }, () => []);
  queue.forEach((car, i) => {
    const lane = laneOfCar(car, i, queue, front);
    (out[lane] ?? out[out.length - 1]).push(i);
  });
  return out;
}

/** 前排可选车辆：每个非空车道的最前一辆，按车道顺序（键盘 1..N 对应第 1..N 条车道） */
export function selectableIndices(queue: readonly CarDef[], front = 4): number[] {
  return queueColumns(queue, front).filter((col) => col.length > 0).map((col) => col[0]);
}

/** 该下标是否为所在车道的第一辆（可选） */
export function isColumnFront(queue: readonly CarDef[], index: number, front = 4): boolean {
  return queueColumns(queue, front).some((col) => col[0] === index);
}

export function slotUnlocked(slot: SlotDef, bonusUnlocked: boolean): boolean {
  return slot.kind === 'normal' || bonusUnlocked;
}

/** 有效入口列：per_slot 用各自 gate；shared 校准模式下所有车位共用底行全部列 */
export function effectiveGateCols(level: LevelDef, slot: SlotDef): number[] {
  if (level.options?.gateMode === 'shared') {
    return Array.from({ length: level.grid.w }, (_, i) => i);
  }
  return slot.gate;
}

export function carColor(car: CarDef): ColorId {
  return car.kind === 'double' && car.segments ? car.segments[0].color : (car.color ?? 'ink');
}

export function carSegment(car: CarDef, index: number): { color: ColorId; cap: number } {
  if (car.kind === 'double' && car.segments) {
    return car.segments[index === 0 ? 0 : 1];
  }
  return { color: car.color ?? 'ink', cap: car.cap ?? 0 };
}

export function isBonusLevel(level: LevelDef): boolean {
  return level.slots.some((slot) => slot.kind === 'bonus');
}

/** 初始局面 */
export function createRun(level: LevelDef, bonusUnlocked: boolean): RunState {
  const { w, h, cells } = level.grid;
  const board: (ColorId | null)[][] = [];
  for (let y = 0; y < h; y += 1) {
    const row: (ColorId | null)[] = [];
    const line = cells[y] ?? '';
    for (let x = 0; x < w; x += 1) {
      const ch = line[x] ?? '.';
      row.push(ch === '.' || ch === '#' ? null : (level.palette[ch] ?? null));
    }
    board.push(row);
  }
  return {
    levelId: level.id,
    board,
    active: [],
    // 开局按行优先把车队分进 C = min(frontSize, 队列长度) 条车道，之后车道随车固定
    queue: level.queue.map((car, i) => ({ ...car, lane: i % clampFront(frontSize(level), level.queue.length) })),
    bonusUnlocked: bonusUnlocked && isBonusLevel(level),
    rngState: normalizeSeed(level.seed),
    undoCount: 0,
    resetUsed: false,
    undoUsed: false,
    clearUsed: 0,
    refreshUsed: 0,
    moves: 0,
    phase: 'idle',
    failReason: null,
  };
}

export function snapshotOf(run: RunState): RunSnapshot {
  return {
    board: run.board.map((row) => row.slice()),
    active: run.active.map((car) => ({ ...car, segments: car.segments.map((s) => ({ ...s })) })),
    queue: run.queue.map((car) => ({ ...car })),
    bonusUnlocked: run.bonusUnlocked,
    rngState: run.rngState,
    moves: run.moves,
  };
}

export function applySnapshot(run: RunState, snap: RunSnapshot): RunState {
  return {
    ...run,
    board: snap.board.map((row) => row.slice()),
    active: snap.active.map((car) => ({ ...car, segments: car.segments.map((s) => ({ ...s })) })),
    queue: snap.queue.map((car) => ({ ...car })),
    bonusUnlocked: snap.bonusUnlocked,
    rngState: snap.rngState,
    moves: snap.moves,
    phase: 'idle',
    failReason: null,
  };
}

export function countPersons(board: readonly (readonly (ColorId | null)[])[]): number {
  let n = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell !== null) n += 1;
    }
  }
  return n;
}

export function colorCounts(board: readonly (readonly (ColorId | null)[])[]): Partial<Record<ColorId, number>> {
  const counts: Partial<Record<ColorId, number>> = {};
  for (const row of board) {
    for (const cell of row) {
      if (cell !== null) counts[cell] = (counts[cell] ?? 0) + 1;
    }
  }
  return counts;
}

export interface Reachable {
  x: number;
  y: number;
  d: number;
  path: CellPoint[];
}

/**
 * R-01..R-03：为颜色 color 找经由入口 cols 可上车的最佳小人。
 * 返回 null 表示当前无人可经该入口上车。
 */
export function pickCell(
  board: readonly (readonly (ColorId | null)[])[],
  gateCols: readonly number[],
  color: ColorId,
): Reachable | null {
  const h = board.length;
  if (h === 0) return null;
  const w = board[0].length;
  const gate = new Set(gateCols.filter((c) => c >= 0 && c < w));
  if (gate.size === 0) return null;

  // 多源 BFS：从「空着的入口格」出发，只穿过空格
  const dist = new Int32Array(w * h).fill(-1);
  const queue: number[] = [];
  const bottom = h - 1;
  for (const g of gate) {
    if (board[bottom][g] === null) {
      const idx = bottom * w + g;
      dist[idx] = 0;
      queue.push(idx);
    }
  }
  for (let head = 0; head < queue.length; head += 1) {
    const idx = queue[head];
    const cx = idx % w;
    const cy = (idx - cx) / w;
    const cd = dist[idx];
    for (const [dx, dy] of DIRS4) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nidx = ny * w + nx;
      if (dist[nidx] !== -1 || board[ny][nx] !== null) continue;
      dist[nidx] = cd + 1;
      queue.push(nidx);
    }
  }

  let best: Reachable | null = null;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (board[y][x] !== color) continue;
      let d = -1;
      if (y === bottom && gate.has(x)) {
        d = 0;
      } else {
        for (const [dx, dy] of DIRS4) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const nd = dist[ny * w + nx];
          if (nd >= 0 && (d === -1 || 1 + nd < d)) d = 1 + nd;
        }
      }
      if (d < 0) continue;
      // 优先：d 最小 → y 更大 → x 更小（R-03）
      if (best && !(d < best.d || (d === best.d && (y > best.y || (y === best.y && x < best.x))))) continue;
      best = { x, y, d, path: buildPath(board, dist, gate, x, y, d) };
    }
  }
  return best;
}

function buildPath(
  board: readonly (readonly (ColorId | null)[])[],
  dist: Int32Array,
  gate: Set<number>,
  sx: number,
  sy: number,
  d: number,
): CellPoint[] {
  const h = board.length;
  const w = board[0].length;
  const bottom = h - 1;
  const path: CellPoint[] = [{ x: sx, y: sy }];
  if (d === 0) return path;
  let x = sx;
  let y = sy;
  let remain = d;
  // 走出自己的格子后，每一步都走向 dist 更小的空格；方向偏好：下、右、左、上
  let started = false;
  while (remain > 0) {
    let chosen: { nx: number; ny: number } | null = null;
    let chosenDist = Infinity;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (!started && board[ny][nx] !== null) continue;
      if (started && board[ny][nx] !== null) continue;
      const nd = dist[ny * w + nx];
      if (nd < 0) continue;
      if (nd < chosenDist) {
        chosenDist = nd;
        chosen = { nx, ny };
      }
    }
    if (!chosen) break;
    started = true;
    x = chosen.nx;
    y = chosen.ny;
    path.push({ x, y });
    remain = chosenDist;
    if (x >= 0 && y === bottom && gate.has(x) && chosenDist === 0) break;
  }
  return path;
}

/** 在给定棋盘上，某颜色最多能被接走几人（上限 cap）——用于“预计可上 N 人” */
export function countPickups(
  board: readonly (readonly (ColorId | null)[])[],
  gateCols: readonly number[],
  color: ColorId,
  cap: number,
): number {
  if (cap <= 0) return 0;
  const clone = board.map((row) => row.slice());
  let n = 0;
  while (n < cap) {
    const pick = pickCell(clone, gateCols, color);
    if (!pick) break;
    clone[pick.y][pick.x] = null;
    n += 1;
  }
  return n;
}

export function emptySlots(run: RunState, level: LevelDef): SlotDef[] {
  return level.slots.filter(
    (slot) => slotUnlocked(slot, run.bonusUnlocked) && !run.active.some((car) => car.slotId === slot.id),
  );
}

/** 选中某列首车时，放入指定空位能接走几人（仅每列最前一排车有效） */
export function previewPickups(run: RunState, level: LevelDef, frontIndex: number, slotId: string): number {
  if (!isColumnFront(run.queue, frontIndex, frontSize(level))) return 0;
  const slot = level.slots.find((s) => s.id === slotId);
  if (!slot || !slotUnlocked(slot, run.bonusUnlocked)) return 0;
  if (run.active.some((car) => car.slotId === slot.id)) return 0;
  const car = run.queue[frontIndex];
  const seg = carSegment(car, 0);
  return countPickups(run.board, effectiveGateCols(level, slot), seg.color, seg.cap);
}

export interface AutoTarget {
  slotId: string;
  /** 本次入位后棋盘总共少掉的小人数（含顺带喂给在停车辆的），用于空位排序 */
  pickups: number;
  /** 这辆车自己的当前段实际上车人数（不超过该段剩余座位），用于“可上 N 人”气泡 */
  ownPickups: number;
  full: boolean;
}

/**
 * 点击车辆后自动选位：在所有空车位里挑“接走人数最多”的；
 * 平手时优先能让这辆车坐满离场的，再优先不立刻判负的，再优先避开 avoidSlotIds
 * （连续点击时动画里正占着的车位，避免几辆车看起来都塞进同一个车位），最后取车位序号靠前的。
 * blockedSlotIds 是硬排除：画面上还停着前一辆车的车位（逻辑已空、但动画未收尾）直接跳过，
 * 只要还有别的可用空位就选别的，不会因为最优解被占着就整次点击失效。
 */
export function bestSlotFor(
  run: RunState,
  level: LevelDef,
  frontIndex: number,
  avoidSlotIds?: ReadonlySet<string>,
  blockedSlotIds?: ReadonlySet<string>,
): AutoTarget | null {
  if (run.phase !== 'idle' || !isColumnFront(run.queue, frontIndex, frontSize(level))) return null;
  const car = run.queue[frontIndex];
  const before = countPersons(run.board);
  let best: (AutoTarget & { fail: boolean; avoid: boolean }) | null = null;
  for (const slot of emptySlots(run, level)) {
    if (blockedSlotIds?.has(slot.id)) continue;
    const res = placeCar(run, level, frontIndex, slot.id);
    if (!res.ok) continue;
    // 总接走人数含被顺带喂饱的在停车辆，用于排序；气泡只报这辆车自己当前段能上的实际人数
    const pickups = before - countPersons(res.run.board);
    const ownPickups = res.events.filter((ev) => ev.type === 'pick' && ev.carId === car.id && ev.segIndex === 0).length;
    const full = !res.run.active.some((a) => a.carId === car.id);
    const fail = res.run.phase === 'fail';
    const avoid = avoidSlotIds?.has(slot.id) ?? false;
    const better = !best
      || pickups > best.pickups
      || (pickups === best.pickups && full && !best.full)
      || (pickups === best.pickups && full === best.full && best.fail && !fail)
      || (pickups === best.pickups && full === best.full && best.fail === fail && best.avoid && !avoid);
    if (better) best = { slotId: slot.id, pickups, ownPickups, full, fail, avoid };
  }
  return best ? { slotId: best.slotId, pickups: best.pickups, ownPickups: best.ownPickups, full: best.full } : null;
}

/** 某列首车自动入位后能接走的预估人数（无空位或不可选时为 null，供“可上 N 人”提示） */
export function bestPickups(run: RunState, level: LevelDef, frontIndex: number): number | null {
  const target = bestSlotFor(run, level, frontIndex);
  return target ? target.pickups : null;
}

function stabilize(run: RunState, level: LevelDef, events: GameEvent[]): void {
  const board = run.board;
  const active = run.active;
  let progressed = true;
  while (progressed) {
    progressed = false;
    let i = 0;
    while (i < active.length) {
      const car = active[i];
      const slot = level.slots.find((s) => s.id === car.slotId);
      if (!slot) {
        active.splice(i, 1);
        continue;
      }
      const cols = effectiveGateCols(level, slot);
      let full = false;
      while (car.remaining > 0) {
        const seg = car.segments[car.segIndex];
        const pick = pickCell(board, cols, seg.color);
        if (!pick) break;
        board[pick.y][pick.x] = null;
        car.remaining -= 1;
        progressed = true;
        events.push({
          type: 'pick',
          carId: car.carId,
          slotId: car.slotId,
          color: seg.color,
          x: pick.x,
          y: pick.y,
          segIndex: car.segIndex,
          remaining: car.remaining,
          path: pick.path,
        });
        if (car.remaining === 0) {
          if (car.kind === 'double' && car.segIndex === 0) {
            car.segIndex = 1;
            car.remaining = car.segments[1].cap;
            events.push({ type: 'segment', carId: car.carId, slotId: car.slotId, segIndex: 1 });
            continue;
          }
          full = true;
          break;
        }
      }
      if (full || car.remaining <= 0) {
        events.push({ type: 'full', carId: car.carId, slotId: car.slotId, kind: car.kind });
        active.splice(i, 1);
        // 不增加 i：后面的车保持相对顺序
      } else {
        i += 1;
      }
    }
  }
}

function evaluate(run: RunState, level: LevelDef): void {
  if (countPersons(run.board) === 0) {
    run.phase = 'win';
    run.failReason = null;
    return;
  }
  const anyEmptySlot = emptySlots(run, level).length > 0;
  const queueEmpty = run.queue.length === 0;
  if (!anyEmptySlot || queueEmpty) {
    run.phase = 'fail';
    run.failReason = !anyEmptySlot && queueEmpty ? 'slots_full_and_queue_empty' : !anyEmptySlot ? 'slots_full' : 'queue_empty';
    return;
  }
  run.phase = 'idle';
  run.failReason = null;
}

export type PlaceResult =
  | { ok: true; run: RunState; events: GameEvent[] }
  | { ok: false; reason: 'phase' | 'front' | 'slot' };

export function placeCar(run: RunState, level: LevelDef, frontIndex: number, slotId: string): PlaceResult {
  if (run.phase !== 'idle') return { ok: false, reason: 'phase' };
  if (!isColumnFront(run.queue, frontIndex, frontSize(level))) return { ok: false, reason: 'front' };
  const slot = level.slots.find((s) => s.id === slotId);
  if (!slot || !slotUnlocked(slot, run.bonusUnlocked)) return { ok: false, reason: 'slot' };
  if (run.active.some((car) => car.slotId === slot.id)) return { ok: false, reason: 'slot' };

  const next: RunState = {
    ...run,
    board: run.board.map((row) => row.slice()),
    active: run.active.map((car) => ({ ...car, segments: car.segments.map((s) => ({ ...s })) })),
    queue: run.queue.slice(),
    moves: run.moves + 1,
    phase: 'resolving',
  };
  const car = next.queue[frontIndex];
  next.queue.splice(frontIndex, 1);
  const segments = car.kind === 'double' && car.segments ? car.segments.map((s) => ({ ...s })) : [{ ...carSegment(car, 0) }];
  const activeCar: ActiveCar = {
    carId: car.id,
    slotId: slot.id,
    kind: car.kind,
    segments,
    segIndex: 0,
    remaining: segments[0].cap,
  };
  next.active.push(activeCar);
  const events: GameEvent[] = [{ type: 'place', car, slotId: slot.id }];
  stabilize(next, level, events);
  evaluate(next, level);
  return { ok: true, run: next, events };
}

/** 消除：按 y 从大到小、同 y 按 x 从小到大清除该色前 K 名，然后全局稳定 */
export function clearColor(
  run: RunState,
  level: LevelDef,
  color: ColorId,
  maxK: number,
): { run: RunState; events: GameEvent[]; cleared: number } {
  const cells: { x: number; y: number; color: ColorId }[] = [];
  for (let y = run.board.length - 1; y >= 0 && cells.length < maxK; y -= 1) {
    for (let x = 0; x < run.board[y].length && cells.length < maxK; x += 1) {
      if (run.board[y][x] === color) cells.push({ x, y, color });
    }
  }
  const next: RunState = {
    ...run,
    board: run.board.map((row) => row.slice()),
    active: run.active.map((car) => ({ ...car, segments: car.segments.map((s) => ({ ...s })) })),
    queue: run.queue.slice(),
    clearUsed: run.clearUsed + 1,
    phase: 'resolving',
  };
  const events: GameEvent[] = [];
  if (cells.length) {
    events.push({ type: 'clear', cells });
    for (const cell of cells) next.board[cell.y][cell.x] = null;
  }
  stabilize(next, level, events);
  evaluate(next, level);
  return { run: next, events, cleared: cells.length };
}

function carCanAcceptNow(run: RunState, level: LevelDef, car: CarDef): boolean {
  const seg = carSegment(car, 0);
  for (const slot of emptySlots(run, level)) {
    if (countPickups(run.board, effectiveGateCols(level, slot), seg.color, seg.cap) > 0) return true;
  }
  return false;
}

export type RefreshLevel = 1 | 2 | 3;

/**
 * 刷新：只重排剩余车队。lv1 随机；lv2 单保底；lv3 双保底。
 * 使用关卡 seed 派生的确定性随机序列。
 */
export function refreshQueue(
  run: RunState,
  level: LevelDef,
  lv: RefreshLevel,
): { run: RunState; events: GameEvent[] } {
  const step = nextRng(run.rngState);
  const { items: shuffledQueue, state } = shuffled(run.queue, step.state);
  let queue = shuffledQueue;
  if (lv >= 2) {
    const usable = queue.filter((car) => carCanAcceptNow(run, level, car));
    const need = lv >= 3 ? Math.min(2, usable.length) : usable.length > 0 ? 1 : 0;
    if (need > 0) {
      const picked = usable.slice(0, need);
      const rest = queue.filter((car) => !picked.includes(car));
      queue = [...picked, ...rest];
    }
  }
  // 刷新是唯一会重新分配车道的操作：洗牌后按行优先重新摆回原有数量的车道，保证前几辆（保底车）落在列首
  const lanes = Math.max(1, columnCount(run.queue, frontSize(level)));
  queue = queue.map((car, i) => ({ ...car, lane: i % lanes }));
  const next: RunState = {
    ...run,
    queue,
    rngState: state,
    refreshUsed: run.refreshUsed + 1,
  };
  return { run: next, events: [{ type: 'refresh', queue: queue.map((c) => ({ ...c })) }] };
}

/** 只读判定：当前局面的结果（不修改传入的 run） */
export function evaluateResult(run: RunState, level: LevelDef): { phase: 'idle' | 'win' | 'fail'; failReason: FailReason | null } {
  const probe: RunState = { ...run, phase: 'idle', failReason: null };
  evaluate(probe, level);
  return { phase: probe.phase === 'resolving' ? 'idle' : probe.phase, failReason: probe.failReason };
}

/** 在克隆局面上执行消除并稳定后的结果（用于“清除后可能堵死”警示） */
export function previewClearOutcome(
  run: RunState,
  level: LevelDef,
  color: ColorId,
  maxK: number,
): { cleared: number; phase: 'idle' | 'win' | 'fail'; failReason: FailReason | null } {
  const clone: RunState = {
    ...run,
    board: run.board.map((row) => row.slice()),
    active: run.active.map((car) => ({ ...car, segments: car.segments.map((s) => ({ ...s })) })),
    queue: run.queue.slice(),
  };
  const out = clearColor(clone, level, color, maxK);
  return { cleared: out.cleared, phase: out.run.phase === 'resolving' ? 'idle' : out.run.phase, failReason: out.run.failReason };
}

export function totalQueueCars(level: LevelDef): number {
  return level.queue.length;
}
