import type * as THREE from 'three';
import { MAZE_CELLS, MAZE_DOOR, MAZE_EXTRA_DOOR, MAZE_ROOM, MAZE_ROOMS } from './Rules';

/** 格子的状态：能走、墙、出口（关着的时候和墙一样挡人） */
export const EMPTY = 0;
export const WALL = 1;
export const GATE = 2;

/** 场地中心那格的编号：格子编号 0..MAZE_CELLS-1，世界坐标 = 编号 - HALF */
const HALF = (MAZE_CELLS - 1) / 2;
/** 每间房连墙一共占的格数 */
const PITCH = MAZE_ROOM + 1;
const SIZE = MAZE_CELLS * MAZE_CELLS;
const ROOMS = MAZE_ROOMS * MAZE_ROOMS;
/** 寻路时，路线往前第几格当目标点 */
const WAYPOINT_STEPS = 3;

export const cellOf = (world: number): number => Math.round(world + HALF);
export const worldOf = (cell: number): number => cell - HALF;

/** 出口在哪：outer 是 "x" 表示它在一条 x 不变的墙上（西墙 / 东墙），门沿着 z 方向展开 */
export interface GateSpot {
  readonly axis: 'x' | 'z';
  readonly fixed: number;
  readonly middle: number;
  /** 门的中心（世界坐标） */
  readonly x: number;
  readonly z: number;
}

/**
 * 迷宫：每局随机生成一堵堵墙，外加在格子上做广度优先搜索的寻路。
 * 只管逻辑，不碰场景；墙的样子在 Arena 里画。
 */
export class Maze {
  /** 每个格子是 EMPTY / WALL / GATE */
  readonly cells = new Uint8Array(SIZE);
  /** 所有能走的格子（不含出口），随机挑出生点、放方块用 */
  readonly free: number[] = [];
  /**
   * 每个挡人的格子所在的两条墙：同一行里连着的墙格是一条横墙，同一列里连着的是一条竖墙。
   * runX[格子 × 2] / runX[格子 × 2 + 1] 是横墙从第几格到第几格，runZ 是竖墙的。碰撞按整条墙算，见 Arena.collideWalls。
   */
  readonly runX = new Int32Array(SIZE * 2);
  readonly runZ = new Int32Array(SIZE * 2);
  gate: GateSpot = { axis: 'x', fixed: 0, middle: 0, x: 0, z: 0 };

  // 广度优先搜索用的数组：都只分配一次
  private readonly queue = new Int32Array(SIZE);
  private readonly depth = new Int32Array(SIZE);
  private readonly stamp = new Uint32Array(SIZE);
  private generation = 0;
  private readonly linkedX = new Uint8Array(ROOMS);
  private readonly linkedZ = new Uint8Array(ROOMS);
  private readonly visited = new Uint8Array(ROOMS);
  private readonly stack: number[] = [];

  constructor() {
    this.reset();
  }

  /** 重新生成一个迷宫 */
  reset(random: () => number = Math.random): void {
    this.cells.fill(WALL);
    this.linkedX.fill(0);
    this.linkedZ.fill(0);
    this.visited.fill(0);

    // 房间里面是空的
    for (let rx = 0; rx < MAZE_ROOMS; rx++) {
      for (let rz = 0; rz < MAZE_ROOMS; rz++) {
        for (let i = 1; i <= MAZE_ROOM; i++) {
          for (let j = 1; j <= MAZE_ROOM; j++) this.cells[this.index(rx * PITCH + i, rz * PITCH + j)] = EMPTY;
        }
      }
    }

    // 深度优先在房间之间打通一个生成树：保证每个房间都走得到
    const start = Math.floor(random() * ROOMS);
    this.visited[start] = 1;
    this.stack.length = 0;
    this.stack.push(start);
    while (this.stack.length > 0) {
      const room = this.stack[this.stack.length - 1];
      const rx = room % MAZE_ROOMS;
      const rz = Math.floor(room / MAZE_ROOMS);
      const next: number[] = [];
      if (rx > 0 && !this.visited[room - 1]) next.push(room - 1);
      if (rx < MAZE_ROOMS - 1 && !this.visited[room + 1]) next.push(room + 1);
      if (rz > 0 && !this.visited[room - MAZE_ROOMS]) next.push(room - MAZE_ROOMS);
      if (rz < MAZE_ROOMS - 1 && !this.visited[room + MAZE_ROOMS]) next.push(room + MAZE_ROOMS);
      if (next.length === 0) {
        this.stack.pop();
        continue;
      }
      const to = next[Math.floor(random() * next.length)];
      this.carve(rx, rz, to % MAZE_ROOMS, Math.floor(to / MAZE_ROOMS), random);
      this.visited[to] = 1;
      this.stack.push(to);
    }
    // 剩下没打通的相邻房间，再随机开一些门，形成环路（不然死路太多）
    for (let rx = 0; rx < MAZE_ROOMS; rx++) {
      for (let rz = 0; rz < MAZE_ROOMS; rz++) {
        if (rx < MAZE_ROOMS - 1 && !this.linkedX[rz * MAZE_ROOMS + rx] && random() < MAZE_EXTRA_DOOR) {
          this.carve(rx, rz, rx + 1, rz, random);
        }
        if (rz < MAZE_ROOMS - 1 && !this.linkedZ[rz * MAZE_ROOMS + rx] && random() < MAZE_EXTRA_DOOR) {
          this.carve(rx, rz, rx, rz + 1, random);
        }
      }
    }

    // 出口：随机一个角上的房间，朝外的那两面墙里随机一面，正中间三格
    const cornerX = random() < 0.5 ? 0 : MAZE_ROOMS - 1;
    const cornerZ = random() < 0.5 ? 0 : MAZE_ROOMS - 1;
    const alongX = random() < 0.5;
    const fixed = (alongX ? cornerZ : cornerX) === 0 ? 0 : MAZE_CELLS - 1;
    const roomAt = (alongX ? cornerX : cornerZ) * PITCH + (MAZE_ROOM + 1) / 2;
    for (let step = -1; step <= 1; step++) {
      const cx = alongX ? roomAt + step : fixed;
      const cz = alongX ? fixed : roomAt + step;
      this.cells[this.index(cx, cz)] = GATE;
    }
    this.gate = {
      axis: alongX ? 'z' : 'x',
      fixed,
      middle: roomAt,
      x: worldOf(alongX ? roomAt : fixed),
      z: worldOf(alongX ? fixed : roomAt),
    };

    this.free.length = 0;
    for (let i = 0; i < SIZE; i++) if (this.cells[i] === EMPTY) this.free.push(i);

    // 横墙和竖墙的长度
    for (let cz = 0; cz < MAZE_CELLS; cz++) {
      let start = -1;
      for (let cx = 0; cx <= MAZE_CELLS; cx++) {
        const solid = cx < MAZE_CELLS && this.blocked(cx, cz);
        if (solid) {
          if (start < 0) start = cx;
          continue;
        }
        if (start < 0) continue;
        for (let i = start; i < cx; i++) {
          this.runX[this.index(i, cz) * 2] = start;
          this.runX[this.index(i, cz) * 2 + 1] = cx - 1;
        }
        start = -1;
      }
    }
    for (let cx = 0; cx < MAZE_CELLS; cx++) {
      let start = -1;
      for (let cz = 0; cz <= MAZE_CELLS; cz++) {
        const solid = cz < MAZE_CELLS && this.blocked(cx, cz);
        if (solid) {
          if (start < 0) start = cz;
          continue;
        }
        if (start < 0) continue;
        for (let i = start; i < cz; i++) {
          this.runZ[this.index(cx, i) * 2] = start;
          this.runZ[this.index(cx, i) * 2 + 1] = cz - 1;
        }
        start = -1;
      }
    }
  }

  /** 这个格子是不是挡人的（墙，或者还没开的出口） */
  blocked(cx: number, cz: number): boolean {
    if (cx < 0 || cz < 0 || cx >= MAZE_CELLS || cz >= MAZE_CELLS) return true;
    return this.cells[cz * MAZE_CELLS + cx] !== EMPTY;
  }

  /** 这个格子是不是要画成墙（出口那三格留空，门模型摆在那里） */
  isWall(cx: number, cz: number): boolean {
    if (cx < 0 || cz < 0 || cx >= MAZE_CELLS || cz >= MAZE_CELLS) return false;
    return this.cells[cz * MAZE_CELLS + cx] === WALL;
  }

  /** (x, z) 这个世界坐标所在的格子是不是墙 */
  wallAt(x: number, z: number): boolean {
    return this.blocked(cellOf(x), cellOf(z));
  }

  /**
   * 从 (sx, sz) 走到 (tx, tz) 的路：在格子上做广度优先搜索，把路线上往前第 3 格的中心写进 out。
   * 目标点落在墙里也没关系，路线会停在墙边。找不到路（不应该发生）时 out 就是目标点本身。
   */
  route(sx: number, sz: number, tx: number, tz: number, out: THREE.Vector2): void {
    const start = this.index(cellOf(sx), cellOf(sz));
    const target = this.index(cellOf(tx), cellOf(tz));
    if (start === target || this.cells[start] !== EMPTY) {
      out.set(tx, tz);
      return;
    }
    const generation = ++this.generation;
    const { queue, depth, stamp, cells } = this;
    queue[0] = start;
    stamp[start] = generation;
    depth[start] = 0;
    let read = 0;
    let write = 1;
    let found = false;
    while (read < write && !found) {
      const cell = queue[read++];
      const cx = cell % MAZE_CELLS;
      const cz = Math.floor(cell / MAZE_CELLS);
      for (let side = 0; side < 4; side++) {
        const nx = cx + (side === 0 ? 1 : side === 1 ? -1 : 0);
        const nz = cz + (side === 2 ? 1 : side === 3 ? -1 : 0);
        if (nx < 0 || nz < 0 || nx >= MAZE_CELLS || nz >= MAZE_CELLS) continue;
        const next = nz * MAZE_CELLS + nx;
        if (stamp[next] === generation) continue;
        // 墙不能穿，只有目标那一格例外
        if (cells[next] !== EMPTY && next !== target) continue;
        stamp[next] = generation;
        depth[next] = depth[cell] + 1;
        if (next === target) {
          found = true;
          break;
        }
        queue[write++] = next;
      }
    }
    if (!found) {
      out.set(tx, tz);
      return;
    }
    // 剩下的路不超过 3 格：直接去目标点。返回起点自己的格心的话，蛇到了格心附近就没有方向了
    // （去出口的最后三格会停在门口进不去）
    if (depth[target] <= WAYPOINT_STEPS) {
      out.set(tx, tz);
      return;
    }
    // 目标那一格只知道深度，不知道是谁指向它的：按深度倒着找回去，一直退到离起点第 3 格的那一格
    // （第一版写成了 depth - 3，退到的是离目标 3 格的地方：路一长，蛇就隔着好几堵墙直奔远处那个点，
    //   全靠撞墙滑行才绕得过去）
    let cx = target % MAZE_CELLS;
    let cz = Math.floor(target / MAZE_CELLS);
    let steps = depth[target];
    while (steps > WAYPOINT_STEPS) {
      let moved = false;
      for (let side = 0; side < 4 && !moved; side++) {
        const nx = cx + (side === 0 ? 1 : side === 1 ? -1 : 0);
        const nz = cz + (side === 2 ? 1 : side === 3 ? -1 : 0);
        if (nx < 0 || nz < 0 || nx >= MAZE_CELLS || nz >= MAZE_CELLS) continue;
        const next = nz * MAZE_CELLS + nx;
        if (stamp[next] === generation && depth[next] === steps - 1) {
          cx = nx;
          cz = nz;
          steps -= 1;
          moved = true;
        }
      }
      if (!moved) break;
    }
    out.set(worldOf(cx), worldOf(cz));
  }

  /** 随机一个能走的格子（世界坐标） */
  randomFree(random: () => number, out: THREE.Vector2): void {
    const cell = this.free[Math.floor(random() * this.free.length)] ?? this.free[0] ?? 0;
    out.set(worldOf(cell % MAZE_CELLS), worldOf(Math.floor(cell / MAZE_CELLS)));
  }

  private index(cx: number, cz: number): number {
    return cz * MAZE_CELLS + cx;
  }

  /** 在 (rx, rz) 和相邻的 (tx, tz) 之间的墙上开一扇门 */
  private carve(rx: number, rz: number, tx: number, tz: number, random: () => number): void {
    const at = 1 + Math.floor(random() * (MAZE_ROOM - MAZE_DOOR + 1));
    if (tx !== rx) {
      this.linkedX[rz * MAZE_ROOMS + rx] = 1;
      const x = Math.max(rx, tx) * PITCH;
      for (let i = 0; i < MAZE_DOOR; i++) this.cells[this.index(x, rz * PITCH + at + i)] = EMPTY;
    } else {
      this.linkedZ[rz * MAZE_ROOMS + rx] = 1;
      const z = Math.max(rz, tz) * PITCH;
      for (let i = 0; i < MAZE_DOOR; i++) this.cells[this.index(rx * PITCH + at + i, z)] = EMPTY;
    }
  }
}
