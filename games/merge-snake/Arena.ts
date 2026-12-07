import * as THREE from 'three';
import {
  ARENA_RADIUS,
  CUBE_REFILL_PER_SECOND,
  CUBE_TARGET,
  MAZE_CELLS,
  MAZE_CUBE_REFILL_PER_SECOND,
  MAZE_CUBE_TARGET,
  MAGNET,
  WALL_HEIGHT,
  cubeSize,
  cubeValueAt,
  hitRadius,
  valueColor,
} from './Rules';
import { cellOf, worldOf, type Maze } from './Maze';
import type { Props } from './Props';
import type { Mode } from './Rules';
import type { AddBlock, Snake } from './Snake';

/** 方块离玩家蛇头至少这么远才长出来 */
const SPAWN_CLEARANCE = 6;
/** 被吃的方块飞向蛇头用多久 */
const EAT_SECONDS = 0.16;
/** 新方块长出来用多久 */
const GROW_SECONDS = 0.25;
/** 迷宫的墙最多合并成多少个长方块（每行最多 21 段） */
const MAX_WALL_RUNS = MAZE_CELLS * ((MAZE_CELLS + 1) / 2);

export interface GroundCube {
  readonly cx: number;
  readonly cz: number;
  readonly x: number;
  readonly z: number;
  value: number;
  readonly size: number;
  /** 0–1：刚长出来时从小变大 */
  grow: number;
}

interface DyingCube {
  readonly x: number;
  readonly z: number;
  readonly value: number;
  readonly size: number;
  readonly target: THREE.Vector3;
  age: number;
  /** 每秒走完全程的多少（1 / 秒数） */
  readonly rate: number;
  /** 被磁铁吸过来的方块：到了以后算它吃到的 */
  readonly eater: Snake | null;
}

/** 磁铁吸过来的方块到了蛇头，等游戏模块去记账 */
export interface Delivery {
  snake: Snake;
  value: number;
}

/** 机器人躲边界用的那个圆：圆心和半径 */
export interface Bounds {
  x: number;
  z: number;
  radius: number;
}

const cellKey = (cx: number, cz: number): string => `${cx},${cz}`;

/**
 * 场地：三种模式共用一套地面，按模式切换显示——
 * 无尽：圆形的方格地面 + 发光环墙 + 墙外更暗的地面；
 * 熔岩：只有岛面，墙外由 Lava 画；
 * 迷宫：地面上摆一堵堵墙（一个 InstancedMesh）。
 * 地面方块放在格点上，一格一个，数量始终维持在这个模式的目标值。
 */
export class Arena {
  readonly group = new THREE.Group();
  /** 机器人要躲的那个圆的边界：无尽 / 迷宫是场地边，熔岩是安全区（每帧由游戏模块更新） */
  readonly bounds: Bounds = { x: 0, z: 0, radius: ARENA_RADIUS };
  /**
   * 新方块从哪里采样：往 out 里写一个候选位置，返回 false 表示这次没采到。
   * 不设的话就是在圆场里均匀采。
   */
  sampler: ((out: THREE.Vector2) => boolean) | null = null;
  /** 这个位置能不能放方块：返回 true 表示不能（墙、道具、熔岩里） */
  blocked: ((x: number, z: number) => boolean) | null = null;
  /** 离危险的边有多远（熔岩模式：到安全区边的距离，负数已经在熔岩里）；其它模式不设 */
  edgeMargin: ((x: number, z: number) => number) | null = null;
  private readonly deliveries: Delivery[] = [];

  private readonly cubes = new Map<string, GroundCube>();
  private readonly dying: DyingCube[] = [];
  private readonly color = new THREE.Color();
  private readonly samplePoint = new THREE.Vector2();
  private refill = 0;
  private target = CUBE_TARGET;
  private refillRate = CUBE_REFILL_PER_SECOND;
  private maze: Maze | null = null;
  private props: Props | null = null;
  private readonly disposables: { dispose(): void }[] = [];

  private readonly outside: THREE.Mesh;
  private readonly rim: THREE.Mesh;
  private readonly wall: THREE.Mesh;
  private readonly walls: THREE.InstancedMesh;
  private readonly wallMatrix = new THREE.Matrix4();

  constructor() {
    const floorTexture = createFloorTexture();
    const floorMaterial = new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.95, metalness: 0 });
    // CircleGeometry 的 uv 铺满整个直径；贴图里是 2×2 格，所以重复次数 = 直径 / 2
    floorTexture.wrapS = floorTexture.wrapT = THREE.RepeatWrapping;
    floorTexture.repeat.set(ARENA_RADIUS + 0.6, ARENA_RADIUS + 0.6);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(ARENA_RADIUS + 0.6, 96), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    this.disposables.push(floorTexture, floorMaterial, floor.geometry);

    // 边框和墙外的地不受灯光影响，颜色直接给准
    const rimMaterial = new THREE.MeshBasicMaterial({ color: 0xeaf8f4 });
    this.rim = new THREE.Mesh(new THREE.RingGeometry(ARENA_RADIUS + 0.6, ARENA_RADIUS + 2.4, 96), rimMaterial);
    this.rim.rotation.x = -Math.PI / 2;
    this.disposables.push(rimMaterial, this.rim.geometry);

    const wallMaterial = new THREE.MeshStandardMaterial({
      color: 0x1fb8d4,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.85,
      roughness: 0.35,
    });
    this.wall = new THREE.Mesh(new THREE.TorusGeometry(ARENA_RADIUS + 2.75, 0.45, 10, 140), wallMaterial);
    this.wall.rotation.x = Math.PI / 2;
    this.wall.position.y = 0.3;
    this.disposables.push(wallMaterial, this.wall.geometry);

    // 比背景色浅一点，看得出场地是浮在一块更暗的地上的
    const outsideMaterial = new THREE.MeshBasicMaterial({ color: 0x143844 });
    this.outside = new THREE.Mesh(new THREE.CircleGeometry(160, 48), outsideMaterial);
    this.outside.rotation.x = -Math.PI / 2;
    this.outside.position.y = -0.08;
    this.disposables.push(outsideMaterial, this.outside.geometry);

    // 迷宫的墙：连成排的墙格合并成一个长方块
    const wallBoxMaterial = new THREE.MeshStandardMaterial({ color: 0xf3e9cf, roughness: 0.78 });
    this.walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wallBoxMaterial, MAX_WALL_RUNS);
    this.walls.count = 0;
    this.walls.frustumCulled = false;
    this.walls.visible = false;
    this.disposables.push(wallBoxMaterial, this.walls.geometry);

    this.group.add(this.outside, floor, this.rim, this.wall, this.walls);
  }

  /** 切换模式：只切换显示和方块的数量，不重建几何体 */
  setMode(mode: Mode, maze: Maze | null, props: Props | null): void {
    this.maze = mode === 'maze' ? maze : null;
    this.props = mode === 'maze' ? props : null;
    const lava = mode === 'lava';
    const mazeMode = mode === 'maze';
    this.rim.visible = !lava;
    this.wall.visible = !lava;
    this.outside.visible = !lava;
    this.walls.visible = mazeMode;
    // 宝箱、磁铁、出口只在迷宫里有
    if (props) props.group.visible = mazeMode;
    this.target = mazeMode ? MAZE_CUBE_TARGET : CUBE_TARGET;
    this.refillRate = mazeMode ? MAZE_CUBE_REFILL_PER_SECOND : CUBE_REFILL_PER_SECOND;
    this.bounds.x = 0;
    this.bounds.z = 0;
    this.bounds.radius = ARENA_RADIUS;
    this.edgeMargin = null;
    if (mazeMode && maze) this.buildWalls(maze);
  }

  /** 开局：清空，重新铺满。avoid 是玩家的出生点，附近不长方块 */
  reset(avoid: THREE.Vector3): void {
    this.cubes.clear();
    this.dying.length = 0;
    this.deliveries.length = 0;
    this.refill = 0;
    while (this.cubes.size < this.target) this.spawnCube(avoid, 1);
  }

  update(dt: number, avoid: THREE.Vector3): void {
    for (const cube of this.cubes.values()) cube.grow = Math.min(1, cube.grow + dt / GROW_SECONDS);

    for (let i = this.dying.length - 1; i >= 0; i--) {
      const cube = this.dying[i];
      cube.age += dt * cube.rate;
      if (cube.age < 1) continue;
      if (cube.eater) this.deliveries.push({ snake: cube.eater, value: cube.value });
      this.dying.splice(i, 1);
    }

    this.refill += this.refillRate * dt;
    while (this.refill >= 1 && this.cubes.size < this.target) {
      this.refill -= 1;
      this.spawnCube(avoid, 0);
    }
    // 采样一直失败的话别把额度攒着，不然安全区一变大就一下子冒出一堆
    if (this.refill > 4) this.refill = 4;
  }

  /** 取走这一帧被磁铁送到的方块（先清空 out） */
  drainDeliveries(out: Delivery[]): void {
    out.length = 0;
    for (const item of this.deliveries) out.push(item);
    this.deliveries.length = 0;
  }

  writeBlocks(add: AddBlock): void {
    for (const cube of this.cubes.values()) {
      add(cube.x, cube.z, cube.size * cube.grow, this.color.setHex(valueColor(cube.value)), cube.value);
    }
    for (const cube of this.dying) {
      const size = cube.size * (1 - cube.age);
      if (size <= 0.001) continue;
      const x = THREE.MathUtils.lerp(cube.x, cube.target.x, cube.age);
      const z = THREE.MathUtils.lerp(cube.z, cube.target.z, cube.age);
      add(x, z, size, this.color.setHex(valueColor(cube.value)), cube.value);
    }
  }

  /**
   * 蛇头和地面方块：吃得下的（方块值 ≤ 蛇头值）吃掉，返回这一帧吃到的总值；
   * 吃不下的把蛇头推开，方块就成了障碍。eat 为 false 时一个也不吃（玩家赢了之后照样滑行，但不再进食）。
   */
  touchHead(snake: Snake, eat = true): number {
    const radius = snake.headSide * 0.5;
    const reach = radius + 1.2;
    const x0 = Math.floor(snake.position.x - reach);
    const x1 = Math.floor(snake.position.x + reach);
    const z0 = Math.floor(snake.position.z - reach);
    const z1 = Math.floor(snake.position.z + reach);
    let eaten = 0;

    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const cube = this.cubes.get(cellKey(cx, cz));
        if (!cube) continue;
        let dx = snake.position.x - cube.x;
        let dz = snake.position.z - cube.z;
        const touch = radius + hitRadius(cube.size);
        const distanceSquared = dx * dx + dz * dz;
        if (distanceSquared >= touch * touch) continue;

        if (eat && cube.value <= snake.head) {
          eaten += cube.value;
          this.cubes.delete(cellKey(cx, cz));
          this.dying.push({
            x: cube.x,
            z: cube.z,
            value: cube.value,
            size: cube.size * cube.grow,
            target: snake.position.clone(),
            age: 0,
            rate: 1 / EAT_SECONDS,
            eater: null,
          });
        } else {
          // 正好压在方块中心时随便给个方向
          if (distanceSquared < 1e-8) {
            dx = 0;
            dz = 1;
          }
          const distance = Math.hypot(dx, dz);
          const push = (touch - distance) / distance;
          snake.position.x += dx * push;
          snake.position.z += dz * push;
        }
      }
    }
    return eaten;
  }

  /**
   * 磁铁：把蛇头附近吃得下的方块吸过来。方块飞到蛇头才算吃到（见 drainDeliveries）。
   * 目标是蛇头的位置本身，所以蛇一边走方块一边追。
   */
  pullCubes(snake: Snake): void {
    const range = MAGNET.range;
    for (const [key, cube] of this.cubes) {
      if (cube.value > snake.head || cube.grow < 0.5) continue;
      const distance = Math.hypot(cube.x - snake.position.x, cube.z - snake.position.z);
      if (distance > range) continue;
      this.cubes.delete(key);
      this.dying.push({
        x: cube.x,
        z: cube.z,
        value: cube.value,
        size: cube.size,
        target: snake.position,
        age: 0,
        rate: MAGNET.speed / Math.max(1, distance),
        eater: snake,
      });
    }
  }

  /** 熔岩模式：把 outside 为 true 的方块烧掉，每烧一个调一次 onBurn */
  burn(outside: (x: number, z: number) => boolean, onBurn: (x: number, z: number, value: number) => void): void {
    for (const [key, cube] of this.cubes) {
      if (!outside(cube.x, cube.z)) continue;
      this.cubes.delete(key);
      onBurn(cube.x, cube.z, cube.value);
    }
  }

  /** 离 (x, z) 不超过 range 的方块，放进 out（先清空） */
  nearby(x: number, z: number, range: number, out: GroundCube[]): void {
    out.length = 0;
    const x0 = Math.floor(x - range);
    const x1 = Math.floor(x + range);
    const z0 = Math.floor(z - range);
    const z1 = Math.floor(z + range);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const cube = this.cubes.get(cellKey(cx, cz));
        if (cube) out.push(cube);
      }
    }
  }

  /** 离 (x, z) 不超过 range、吃得下（值不超过 maxValue）的方块里，按"值 / (距离 + 6)"挑最值得去的那个 */
  pickCube(x: number, z: number, range: number, maxValue: number): GroundCube | null {
    let best: GroundCube | null = null;
    let bestScore = 0;
    for (const cube of this.cubes.values()) {
      if (cube.value > maxValue) continue;
      const distance = Math.hypot(cube.x - x, cube.z - z);
      if (distance > range) continue;
      const score = cube.value / (distance + 6);
      if (score > bestScore) {
        bestScore = score;
        best = cube;
      }
    }
    return best;
  }

  /** 迷宫模式：离 (x, z) 不超过 range 的、还没开的宝箱里最近的一个；返回它和距离 */
  pickChest(x: number, z: number, range: number): { chest: { x: number; z: number }; distance: number } | null {
    const chests = this.props?.chests;
    if (!chests) return null;
    let best: { chest: { x: number; z: number }; distance: number } | null = null;
    for (const chest of chests) {
      if (chest.open) continue;
      const distance = Math.hypot(chest.x - x, chest.z - z);
      if (distance > range || (best && distance >= best.distance)) continue;
      best = { chest, distance };
    }
    return best;
  }

  /** 从 (x, z) 去 (gx, gz)：迷宫里返回路线上往前第 3 格（绕墙），其它模式就是目标点本身 */
  route(x: number, z: number, gx: number, gz: number, out: THREE.Vector2): void {
    if (this.maze) this.maze.route(x, z, gx, gz, out);
    else out.set(gx, gz);
  }

  /**
   * 迷宫的墙：蛇头撞上去就被推出来，不会穿墙、不会死。
   * 同时告诉蛇"贴着哪面墙"（法线朝向蛇的那一侧）和该往哪边滑，蛇下一帧转向时会用上，所以是滑过去而不是顶住。
   */
  collideWalls(snake: Snake): void {
    const maze = this.maze;
    if (!maze) return;
    const half = snake.headSide * 0.5 + 0.02;
    let contact: Snake['wall'] = null;
    let touchedAny = false;

    // 最多推两轮：从墙角上被推出来以后可能又顶到另一面
    for (let pass = 0; pass < 2; pass++) {
      let touched = false;
      const px = snake.position.x;
      const pz = snake.position.z;
      const cx0 = cellOf(px) - 2;
      const cz0 = cellOf(pz) - 2;
      for (let cx = cx0; cx <= cx0 + 4; cx++) {
        for (let cz = cz0; cz <= cz0 + 4; cz++) {
          if (!maze.blocked(cx, cz)) continue;
          const wx = worldOf(cx);
          const wz = worldOf(cz);
          const overlapX = Math.min(px + half, wx + 0.5) - Math.max(px - half, wx - 0.5);
          const overlapZ = Math.min(pz + half, wz + 0.5) - Math.max(pz - half, wz - 0.5);
          if (overlapX <= 0 || overlapZ <= 0) continue;
          touched = true;
          // 从扎得浅的那一边推出来
          if (overlapX < overlapZ) {
            snake.position.x += px < wx ? -overlapX : overlapX;
            contact = { nx: px < wx ? -1 : 1, nz: 0, sign: slideSign(snake, px < wx ? -1 : 1, 0, contact ?? snake.wall) };
          } else {
            snake.position.z += pz < wz ? -overlapZ : overlapZ;
            contact = { nx: 0, nz: pz < wz ? -1 : 1, sign: slideSign(snake, 0, pz < wz ? -1 : 1, contact ?? snake.wall) };
          }
        }
      }
      if (!touched) break;
      touchedAny = true;
    }
    // 没贴着墙就要清掉，不然蛇会一直以为自己顶着墙
    snake.wall = touchedAny ? contact : null;
  }

  /** 离 (x, z) 不超过 range 的墙格中心，[x, z, x, z, …] 放进 out（先清空） */
  wallsNear(x: number, z: number, range: number, out: number[]): void {
    out.length = 0;
    const maze = this.maze;
    if (!maze) return;
    const cx0 = cellOf(x - range);
    const cx1 = cellOf(x + range);
    const cz0 = cellOf(z - range);
    const cz1 = cellOf(z + range);
    const limit = (range + 0.5) * (range + 0.5);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        if (!maze.blocked(cx, cz)) continue;
        const wx = worldOf(cx);
        const wz = worldOf(cz);
        if ((wx - x) * (wx - x) + (wz - z) * (wz - z) > limit) continue;
        out.push(wx, wz);
      }
    }
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }

  /** 随机找一个空格放方块：离玩家远一点，不压着别的方块，不在不能放的地方 */
  private spawnCube(avoid: THREE.Vector3, grow: number): void {
    for (let tries = 0; tries < 40; tries++) {
      if (!this.sample()) continue;
      const x = this.samplePoint.x;
      const z = this.samplePoint.y;
      if (this.blocked?.(x, z)) continue;
      const key = cellKey(Math.round(x), Math.round(z));
      if (this.cubes.has(key)) continue;
      if (Math.hypot(x - avoid.x, z - avoid.z) < SPAWN_CLEARANCE) continue;

      const value = cubeValueAt(Math.hypot(x, z));
      this.cubes.set(key, { cx: Math.round(x), cz: Math.round(z), x, z, value, size: cubeSize(value), grow });
      return;
    }
  }

  /** 采一个候选位置；没设采样器就是在圆场里均匀采 */
  private sample(): boolean {
    if (this.sampler) return this.sampler(this.samplePoint);
    const angle = Math.random() * Math.PI * 2;
    // 开方一下，让方块在圆里铺得均匀
    const distance = Math.sqrt(Math.random()) * (ARENA_RADIUS - 1.4);
    const x = Math.round(Math.cos(angle) * distance);
    const z = Math.round(Math.sin(angle) * distance);
    if (Math.hypot(x, z) > ARENA_RADIUS - 1.4) return false;
    this.samplePoint.set(x, z);
    return true;
  }

  /** 把迷宫里的墙格按行合并成长方块，写进实例 */
  private buildWalls(maze: Maze): void {
    let count = 0;
    for (let cz = 0; cz < MAZE_CELLS && count < MAX_WALL_RUNS; cz++) {
      let start = -1;
      for (let cx = 0; cx <= MAZE_CELLS && count < MAX_WALL_RUNS; cx++) {
        const wall = cx < MAZE_CELLS && maze.isWall(cx, cz);
        if (wall) {
          if (start < 0) start = cx;
          continue;
        }
        if (start < 0) continue;
        const length = cx - start;
        this.wallMatrix.makeScale(length, WALL_HEIGHT, 1);
        this.wallMatrix.setPosition(worldOf(start) + (length - 1) / 2, WALL_HEIGHT / 2, worldOf(cz));
        this.walls.setMatrixAt(count++, this.wallMatrix);
        start = -1;
      }
    }
    this.walls.count = count;
    this.walls.instanceMatrix.needsUpdate = true;
  }
}

/** 贴着法线为 (nx, nz) 的墙往哪边滑：优先看蛇想去的那边，分不出来就沿用上一帧的 */
function slideSign(snake: Snake, nx: number, nz: number, previous: Snake['wall']): number {
  // 切向 = 法线转 90°
  const tx = -nz;
  const tz = nx;
  const source = snake.desired ?? snake.direction;
  const along = source.x * tx + source.y * tz;
  if (Math.abs(along) < 0.15 && previous) return previous.sign;
  return along < 0 ? -1 : 1;
}

/** 地面贴图：2×2 格的薄荷绿棋盘格，带格线。运行时画，不需要图片文件 */
function createFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#cfeee6';
    context.fillRect(0, 0, 256, 256);
    context.fillStyle = '#c5e9df';
    context.fillRect(0, 0, 128, 128);
    context.fillRect(128, 128, 128, 128);
    context.strokeStyle = '#b7ddd2';
    context.lineWidth = 3;
    context.strokeRect(0, 0, 256, 256);
    context.beginPath();
    context.moveTo(128, 0);
    context.lineTo(128, 256);
    context.moveTo(0, 128);
    context.lineTo(256, 128);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
