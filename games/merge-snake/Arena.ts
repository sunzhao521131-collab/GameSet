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
import { addGloss } from './Gloss';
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
 * 蛇头离墙不到这么远也算"贴着墙"。只认真扎进去的话，沿墙滑的时候一帧贴着、一帧离开，
 * 蛇一顿一顿的，速度也上不去
 */
const CONTACT_SKIN = 0.06;
/** 迷宫墙的颜色：侧面是奶油黄，顶面接近白（两色差一点，墙才有厚度感） */
const WALL_SIDE = 0xffe6a6;
const WALL_TOP = 0xfffaf0;
/** 地上撒多少草丛、多少小花 */
const DECOR_TUFTS = 150;
const DECOR_FLOWERS = 70;
const BLOOM_COLORS = [0xffffff, 0xffe066, 0xff9ec4, 0xbfe6ff] as const;
/** 撒花草用的随机数种子 */
const DECOR_SEED = 20260412;
/** 地面方块浮在空中的高度（最低、最高）和摇晃的幅度（弧度） */
const CUBE_HOVER = { low: 0.03, high: 0.1, sway: 0.16 };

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
  /** 草丛和小花（在 buildDecor 里建） */
  private readonly decor = new THREE.Group();
  private tufts!: THREE.InstancedMesh;
  private stems!: THREE.InstancedMesh;
  private blooms!: THREE.InstancedMesh;
  private readonly decorMatrix = new THREE.Matrix4();
  private readonly decorColor = new THREE.Color();
  private decorState = DECOR_SEED;

  constructor() {
    const floorTexture = createFloorTexture();
    const floorMaterial = new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.95, metalness: 0 });
    // CircleGeometry 的 uv 铺满整个直径；贴图里是 2×2 格，所以重复次数 = 直径 / 2
    floorTexture.wrapS = floorTexture.wrapT = THREE.RepeatWrapping;
    floorTexture.repeat.set(ARENA_RADIUS + 0.6, ARENA_RADIUS + 0.6);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(ARENA_RADIUS + 0.6, 96), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.disposables.push(floorTexture, floorMaterial, floor.geometry);

    // 边框和墙外的地不受灯光影响，颜色直接给准：一圈奶油色的沙边，外面是更深的一块地，看得出场地是浮在上面的
    const rimMaterial = new THREE.MeshBasicMaterial({ color: 0xffefbf });
    this.rim = new THREE.Mesh(new THREE.RingGeometry(ARENA_RADIUS + 0.6, ARENA_RADIUS + 2.4, 96), rimMaterial);
    this.rim.rotation.x = -Math.PI / 2;
    this.disposables.push(rimMaterial, this.rim.geometry);

    // 场地边上一圈发光的围栏，暖白色；表面光滑，有一道亮亮的反光
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: 0xfff2cc,
      emissive: 0xffc85c,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    addGloss(wallMaterial);
    this.wall = new THREE.Mesh(new THREE.TorusGeometry(ARENA_RADIUS + 2.75, 0.45, 10, 140), wallMaterial);
    this.wall.rotation.x = Math.PI / 2;
    this.wall.position.y = 0.3;
    this.disposables.push(wallMaterial, this.wall.geometry);

    const outsideMaterial = new THREE.MeshBasicMaterial({ color: 0x16463c });
    this.outside = new THREE.Mesh(new THREE.CircleGeometry(160, 48), outsideMaterial);
    this.outside.rotation.x = -Math.PI / 2;
    this.outside.position.y = -0.08;
    this.disposables.push(outsideMaterial, this.outside.geometry);

    // 迷宫的墙：连成排的墙格合并成一个长方块。奶油色的玩具砖：顶面更白，根上压暗一点；上过蜡似的有一点反光
    const wallTop = new THREE.Color(WALL_TOP);
    const wallBoxMaterial = new THREE.MeshStandardMaterial({
      color: WALL_SIDE,
      emissive: 0xffd9a0,
      emissiveIntensity: 0.16,
      roughness: 0.45,
    });
    wallBoxMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader = `varying vec3 vLocal;\nvarying vec3 vLocalNormal;\n${shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nvLocal = position;\nvLocalNormal = objectNormal;',
      )}`;
      shader.fragmentShader = `varying vec3 vLocal;\nvarying vec3 vLocalNormal;\n${shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${wallTop.r}, ${wallTop.g}, ${wallTop.b}), smoothstep(0.6, 0.95, vLocalNormal.y));
        diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(-0.5, 0.25, vLocal.y));`,
      )}`;
    };
    addGloss(wallBoxMaterial, { strength: 0.8 });
    this.walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wallBoxMaterial, MAX_WALL_RUNS);
    this.walls.count = 0;
    this.walls.frustumCulled = false;
    this.walls.visible = false;
    this.walls.castShadow = true;
    this.walls.receiveShadow = true;
    this.disposables.push(wallBoxMaterial, this.walls.geometry);

    this.group.add(this.outside, floor, this.rim, this.wall, this.walls);
    this.buildDecor();
  }

  /** 草丛和小花：三个实例网格，摆在哪里由 scatterDecor 决定 */
  private buildDecor(): void {
    this.tufts = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.13, 0.17, 5),
      new THREE.MeshStandardMaterial({ color: 0x9be862, roughness: 0.9 }),
      DECOR_TUFTS,
    );
    this.stems = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.016, 0.022, 0.26, 4),
      new THREE.MeshStandardMaterial({ color: 0x5cc45e, roughness: 0.9 }),
      DECOR_FLOWERS,
    );
    this.blooms = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.105, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
      DECOR_FLOWERS,
    );
    for (const mesh of [this.tufts, this.stems, this.blooms]) {
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.decor.add(mesh);
    }
    this.group.add(this.decor);
  }

  /**
   * 撒草丛和小花。avoid 是玩家的出生点，那一带留空。
   * 小东西不参与碰撞，方块长在它们上面也没关系。每次摆法都一样（固定的随机种子），重开不会闪来闪去。
   */
  private scatterDecor(avoid: THREE.Vector3): void {
    const matrix = this.decorMatrix;
    const reach = ARENA_RADIUS - 1.6;
    const wanted = DECOR_TUFTS + DECOR_FLOWERS;
    // 先定位置：前面一截给草丛，后面的给小花
    const spots: number[] = [];
    for (let tries = 0; tries < wanted * 10 && spots.length < wanted * 2; tries++) {
      const x = (this.decorRandom() * 2 - 1) * reach;
      const z = (this.decorRandom() * 2 - 1) * reach;
      if (Math.hypot(x, z) > reach || Math.hypot(x - avoid.x, z - avoid.z) < 2.6) continue;
      if (this.blocked?.(x, z)) continue;
      spots.push(x, z);
    }
    const found = spots.length / 2;
    const tufts = Math.min(DECOR_TUFTS, found);
    const flowers = Math.min(DECOR_FLOWERS, found - tufts);
    for (let i = 0; i < tufts; i++) {
      matrix.makeRotationY(this.decorRandom() * Math.PI);
      matrix.setPosition(spots[i * 2], 0.1, spots[i * 2 + 1]);
      this.tufts.setMatrixAt(i, matrix);
    }
    for (let i = 0; i < flowers; i++) {
      const x = spots[(tufts + i) * 2];
      const z = spots[(tufts + i) * 2 + 1];
      matrix.identity().setPosition(x, 0.13, z);
      this.stems.setMatrixAt(i, matrix);
      matrix.makeTranslation(x, 0.29, z);
      this.blooms.setMatrixAt(i, matrix);
      this.blooms.setColorAt(i, this.decorColor.setHex(BLOOM_COLORS[i % BLOOM_COLORS.length]));
    }
    this.tufts.count = tufts;
    this.stems.count = this.blooms.count = flowers;
    for (const mesh of [this.tufts, this.stems, this.blooms]) mesh.instanceMatrix.needsUpdate = true;
    if (this.blooms.instanceColor) this.blooms.instanceColor.needsUpdate = true;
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
    // 熔岩会没过草地，花草露在熔岩上面很怪，这个模式不摆
    this.decor.visible = !lava;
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
    this.decorState = DECOR_SEED;
    this.scatterDecor(avoid);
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

  /** 把地面方块写进实例。地面方块不是钉在地上的：浮在空中轻轻上下、左右摇一点，看着像等着被捡 */
  writeBlocks(add: AddBlock, time = 0): void {
    for (const cube of this.cubes.values()) {
      // 每个方块按格子坐标错开相位
      const phase = cube.cx * 1.7 + cube.cz * 2.9;
      const lift = THREE.MathUtils.lerp(CUBE_HOVER.low, CUBE_HOVER.high, Math.sin(time * 2.3 + phase) * 0.5 + 0.5);
      const sway = Math.sin(time * 1.4 + phase) * CUBE_HOVER.sway;
      add(cube.x, cube.z, cube.size * popIn(cube.grow), this.color.setHex(valueColor(cube.value)), cube.value, lift, sway);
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
   * 按整条墙算（一整行或一整列连着的墙格是一条）：一格一格算的话，一面平墙就成了台阶，蛇头擦到两个格子的交界就被顶得左右乱抖。
   */
  collideWalls(snake: Snake): void {
    const maze = this.maze;
    if (!maze) return;
    const half = snake.headSide * 0.5 + 0.02;
    const wanted = snake.desired ?? snake.direction;
    // 该顺着滑的是蛇最想往里扎的那面墙；都只是擦着的话，就是扎得最深的那面
    let touchedAny = false;
    let primaryNX = 0;
    let primaryNZ = 0;
    let bestPush = 0.1;
    let deepNX = 0;
    let deepNZ = 0;
    let bestDepth = -Infinity;

    /** 蛇头的方框和一条墙（格子 ax0..ax1 × az0..az1）扎在一起就推出来；返回是不是真的推了 */
    const touch = (ax0: number, ax1: number, az0: number, az1: number): boolean => {
      const px = snake.position.x;
      const pz = snake.position.z;
      const overlapX = Math.min(px + half, worldOf(ax1) + 0.5) - Math.max(px - half, worldOf(ax0) - 0.5);
      const overlapZ = Math.min(pz + half, worldOf(az1) + 0.5) - Math.max(pz - half, worldOf(az0) - 0.5);
      // 离墙不到一指宽也算贴着（见 CONTACT_SKIN）
      if (overlapX <= -CONTACT_SKIN || overlapZ <= -CONTACT_SKIN) return false;
      touchedAny = true;
      // 贴的是扎得浅（离得近）的那一面；真扎进去了才推出来，只是擦着就不用
      const sideX = overlapX < overlapZ;
      const nx = sideX ? (px * 2 < worldOf(ax0) + worldOf(ax1) ? -1 : 1) : 0;
      const nz = sideX ? 0 : pz * 2 < worldOf(az0) + worldOf(az1) ? -1 : 1;
      const depth = sideX ? overlapX : overlapZ;
      if (depth > 0) {
        snake.position.x += nx * depth;
        snake.position.z += nz * depth;
      }
      if (-(wanted.x * nx + wanted.y * nz) > bestPush) {
        bestPush = -(wanted.x * nx + wanted.y * nz);
        primaryNX = nx;
        primaryNZ = nz;
      }
      if (depth > bestDepth) {
        bestDepth = depth;
        deepNX = nx;
        deepNZ = nz;
      }
      return depth > 0;
    };

    // 最多推两轮：从墙角上被推出来以后可能又顶到另一面
    for (let pass = 0; pass < 2; pass++) {
      let pushed = false;
      const cx0 = cellOf(snake.position.x) - 2;
      const cz0 = cellOf(snake.position.z) - 2;
      for (let cx = cx0; cx <= cx0 + 4; cx++) {
        for (let cz = cz0; cz <= cz0 + 4; cz++) {
          if (!maze.blocked(cx, cz)) continue;
          const cell = cz * MAZE_CELLS + cx;
          const x0 = maze.runX[cell * 2];
          const x1 = maze.runX[cell * 2 + 1];
          const z0 = maze.runZ[cell * 2];
          const z1 = maze.runZ[cell * 2 + 1];
          // 孤零零一格的墙就按这一格算；连着的只按整条算，不然交界处又会把它当成台阶
          if (x1 > x0) pushed = touch(x0, x1, cz, cz) || pushed;
          if (z1 > z0) pushed = touch(cx, cx, z0, z1) || pushed;
          if (x1 === x0 && z1 === z0) pushed = touch(cx, cx, cz, cz) || pushed;
        }
      }
      if (!pushed) break;
    }

    // 没贴着墙就要清掉，不然蛇会一直以为自己顶着墙
    if (!touchedAny) {
      snake.wall = null;
      snake.slide = null;
      return;
    }
    const nx = bestDepth === -Infinity || bestPush > 0.1 ? primaryNX : deepNX;
    const nz = bestDepth === -Infinity || bestPush > 0.1 ? primaryNZ : deepNZ;
    snake.wall = { nx, nz, sign: slideSign(snake, maze, nx, nz) };
    snake.slide = snake.wall;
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
    for (const mesh of [this.tufts, this.stems, this.blooms]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }

  /** 撒花草用的随机数：固定的种子，每次开局从头来，所以同一局里摆法不闪 */
  private decorRandom(): number {
    this.decorState = (this.decorState * 1664525 + 1013904223) >>> 0;
    return this.decorState / 4294967296;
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

/**
 * 贴着法线为 (nx, nz) 的墙往哪边滑：想往哪边就去哪边；正对着墙（分不出）就沿着上一帧的方向接着滑，
 * 上一帧没贴这面墙的话，就往墙两头空得多的那一头走。
 */
function slideSign(snake: Snake, maze: Maze, nx: number, nz: number): number {
  // 切向 = 法线转 90°
  const tx = -nz;
  const tz = nx;
  const source = snake.desired ?? snake.direction;
  const along = source.x * tx + source.y * tz;
  if (Math.abs(along) >= 0.15) return along < 0 ? -1 : 1;
  const last = snake.slide;
  if (last && last.nx === nx && last.nz === nz) return last.sign;
  return openSide(snake, maze, nx, nz);
}

/** 沿着墙往 sign 那一头能走出几格（最多数 3 格）：贴着墙和离墙远的那条边各探一次，蛇头有宽度 */
function roomAlong(snake: Snake, maze: Maze, nx: number, nz: number, sign: number): number {
  const reach = snake.headSide * 0.5;
  for (let step = 1; step <= 3; step++) {
    const x = snake.position.x - nz * sign * step;
    const z = snake.position.z + nx * sign * step;
    if (maze.wallAt(x - nx * (reach - 0.12), z - nz * (reach - 0.12)) || maze.wallAt(x + nx * reach, z + nz * reach)) return step - 1;
  }
  return 3;
}

/** 正对着墙、又没有上一帧的方向可沿用：往空得多的那一头滑；两头一样空就顺着现在的方向 */
function openSide(snake: Snake, maze: Maze, nx: number, nz: number): number {
  const plus = roomAlong(snake, maze, nx, nz, 1);
  const minus = roomAlong(snake, maze, nx, nz, -1);
  if (plus !== minus) return plus > minus ? 1 : -1;
  const along = snake.direction.x * -nz + snake.direction.y * nx;
  return along < 0 ? -1 : 1;
}

/** 新长出来的方块从小变大，最后会弹过头一点再落回来 */
function popIn(grow: number): number {
  if (grow >= 1) return 1;
  const back = 1.70158;
  const undone = grow - 1;
  return 1 + (back + 1) * undone * undone * undone + back * undone * undone;
}

/** 地面贴图：2×2 格的草地棋盘格，撒了一点深浅的草叶，格线是很淡的浅色。运行时画，不需要图片文件 */
function createFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#6bcb5b';
    context.fillRect(0, 0, 256, 256);
    context.fillStyle = '#60c050';
    context.fillRect(0, 0, 128, 128);
    context.fillRect(128, 128, 128, 128);
    // 草叶：竖着的小短条，亮的和暗的各撒一些
    for (let i = 0; i < 320; i++) {
      const x = Math.random() * 254;
      const y = Math.random() * 250;
      context.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 200, 0.16)' : 'rgba(16, 92, 36, 0.14)';
      context.fillRect(x, y, 2, 5 + (i % 3));
    }
    context.strokeStyle = 'rgba(255, 255, 255, 0.2)';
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
