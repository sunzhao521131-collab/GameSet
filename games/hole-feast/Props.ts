import * as THREE from 'three';
import { GRID, PITCH, isLand, roadCenter, type CarSpawn, type PedSpawn, type PropSpawn } from './City';
import type { Hole } from './Hole';
import { MODEL_BY_KIND, placeholderGeometry } from './Models';
import { EAT_RATIO, type DeviceLimits } from './Rules';
import { damp, easeIn, type VertexGeometry } from './util';

/**
 * 城市里所有能被吞的小东西：路灯、长椅、树、汽车、行人……
 *
 * 每种物件一个 InstancedMesh，共用一个材质，所以全城三千件东西只要几十个绘制调用。
 * 不动的东西（路灯、树、停着的车……）还有一份按 4×4 分块的网格：
 * 镜头只看到一小块城市时，画面外的整块都不用画；镜头拉远后再换回每种一个的全城网格。
 * 会走动的（行人、行驶的车）满城跑，各占一个网格，不参与裁剪。
 *
 * 物件分三种：
 * - still：站着不动的
 * - car：沿着车道开，看红绿灯、跟车
 * - ped：在人行道上走来走去，或者在广场公园里溜达；黑洞靠近就四散逃跑
 *
 * 任何一个黑洞（玩家的或 AI 的）从下面经过，吞得动的就掉进去。
 */

/** 车道是环形的：车从这个范围的一头出去，从另一头回来 */
const LOOP = 186;
/** 红绿灯一个周期：南北绿 9 秒、黄 2 秒，东西绿 9 秒、黄 2 秒 */
const LIGHT_CYCLE = 22;
/** 停车线离路口中心多远 */
const STOP_LINE = 8;
/** 跟车：车头离前车车尾近到这个距离开始减速，再近到 FOLLOW_STOP 就停住 */
const FOLLOW_NEAR = 14;
const FOLLOW_STOP = 3.5;
/** 行人看到黑洞多远开始跑，跑多快 */
const PANIC_RANGE = 3;
const PANIC_SPEED = 3.9;

/** 空间网格：每个格子 8 米，用来快速找「黑洞附近有什么」 */
const CELL = 8;
const GRID_MIN = -208;
const GRID_COUNT = 52;

/** 镜头离玩家超过这么远（大约 LV6 起），整座城基本都在画面里，改画全城网格 */
const MERGE_DISTANCE = 118;
/** 镜头拉远以后，比这小的东西不再投影（那么远也看不清小东西的影子） */
const FAR_SHADOW_MIN_SIZE = 1.4;

/** 太密的小物件留多少：桌面全留，手机上按种类抽掉一部分 */
const DESKTOP_KEEP: Readonly<Record<string, number>> = { lamp: 0.65 };
const MOBILE_KEEP: Readonly<Record<string, number>> = {
  lamp: 0.4,
  bush: 0.65,
  hydrant: 0.65,
  bin: 0.65,
  mailbox: 0.65,
  bollard: 0.6,
  bench: 0.7,
  planter: 0.8,
  umbrella: 0.75,
  traffic: 0.85,
};

export type PropMode = 'still' | 'car' | 'ped';

export interface PropItem {
  /** 在自己那个网格里的序号 */
  readonly index: number;
  readonly mesh: THREE.InstancedMesh;
  /** 不动的东西同时登记在一个「全城一张」的网格里：镜头拉得很远、整座城都在画面里时改画它，省绘制调用 */
  readonly merged: THREE.InstancedMesh | null;
  readonly mergedIndex: number;
  readonly kind: string;
  readonly size: number;
  readonly points: number;
  readonly mode: PropMode;
  readonly spawn: PropSpawn | CarSpawn | PedSpawn;
  x: number;
  y: number;
  z: number;
  /** 朝向 */
  rot: number;
  readonly baseScale: number;
  state: 'idle' | 'falling' | 'gone';
  // ---- 正在掉进黑洞
  hole: Hole | null;
  fallT: number;
  /** 掉进去时相对洞心的位置和方向 */
  offX: number;
  offZ: number;
  dirX: number;
  dirZ: number;
  swirl: number;
  tilt: number;
  shrink: number;
  // ---- 会动的
  speed: number;
  readonly cruise: number;
  /** 车头到车尾多长，跟车时用 */
  readonly length: number;
  vx: number;
  vz: number;
  phase: number;
  // ---- 汽车
  readonly lane: number;
  s: number;
  dir: 1 | -1;
  axis: 'x' | 'z';
  fixed: number;
  // ---- 行人
  targetX: number;
  targetZ: number;
  wait: number;
}

interface Placement {
  readonly spawn: PropSpawn | CarSpawn | PedSpawn;
  readonly mode: PropMode;
  readonly cruise: number;
  /** 不动的东西按象限分网格：0 到 3；会走动的是 -1 */
  readonly chunk: number;
}

export interface PropEvents {
  /** 一个东西开始掉进黑洞 */
  readonly onSwallow?: (item: PropItem, hole: Hole) => void;
}

/** 名额不够时按固定步长抽样，保证各个街区、各条车道都还有人 */
function sample<T>(list: readonly T[], limit: number): readonly T[] {
  if (list.length <= limit) return list;
  const stride = list.length / limit;
  const result: T[] = [];
  for (let i = 0; i < limit; i++) result.push(list[Math.floor(i * stride)]);
  return result;
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** 城市按 4×4 分成 16 块，每块 100 米见方 */
function chunkOf(x: number, z: number): number {
  const column = Math.min(3, Math.max(0, Math.floor((x + 200) / 100)));
  const row = Math.min(3, Math.max(0, Math.floor((z + 200) / 100)));
  return column + row * 4;
}

export class Props {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly items: PropItem[] = [];
  /** 每条车道上有哪些车，跟车用 */
  private readonly laneCars: PropItem[][] = [];
  private readonly lanes: readonly { axis: 'x' | 'z'; fixed: number; dir: 1 | -1 }[];
  private readonly cells: PropItem[][] = [];
  private readonly events: PropEvents;
  private readonly onMobile: boolean;
  /** 每种不动的东西一个全城网格 */
  private readonly mergedMeshes: THREE.InstancedMesh[] = [];
  private readonly chunkMeshes: THREE.InstancedMesh[] = [];
  private mergedMode = false;
  /** 每个分块网格的包围盒，裁剪用 */
  private readonly boxes = new Map<THREE.InstancedMesh, THREE.Box3>();
  /** 全城网格对应的物件尺寸，决定远景里要不要投影 */
  private readonly mergedSizes = new Map<THREE.InstancedMesh, number>();
  private readonly frustum = new THREE.Frustum();
  private readonly view = new THREE.Matrix4();

  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly yawQuaternion = new THREE.Quaternion();
  private readonly tiltEuler = new THREE.Euler();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();

  constructor(city: { props: readonly PropSpawn[]; peds: readonly PedSpawn[]; cars: readonly CarSpawn[]; lanes: readonly { axis: 'x' | 'z'; fixed: number; dir: 1 | -1 }[] }, material: THREE.Material, limits: DeviceLimits, geometries: ReadonlyMap<string, VertexGeometry>, mobile: boolean, events: PropEvents) {
    this.events = events;
    this.onMobile = mobile;
    this.lanes = city.lanes;
    const keep = mobile ? MOBILE_KEEP : DESKTOP_KEEP;

    // 先决定哪些东西留在场上，再按「种类 + 象限」数一遍，好开网格
    const placements: Placement[] = [];
    const seen = new Map<string, number>();
    for (const spawn of city.props) {
      const ratio = keep[spawn.kind] ?? 1;
      const order = seen.get(spawn.kind) ?? 0;
      seen.set(spawn.kind, order + 1);
      // 按固定步长抽，不依赖随机数，每次打开都一样
      if (ratio < 1 && order % 20 >= Math.round(ratio * 20)) continue;
      placements.push({ spawn, mode: 'still', cruise: 0, chunk: chunkOf(spawn.x, spawn.z) });
    }
    for (const spawn of sample(city.peds, limits.pedestrians)) placements.push({ spawn, mode: 'ped', cruise: spawn.speed, chunk: -1 });
    for (const spawn of sample(city.cars, limits.cars)) placements.push({ spawn, mode: 'car', cruise: spawn.speed, chunk: -1 });

    const counts = new Map<string, number>();
    const keyOf = (spawn: PropSpawn | CarSpawn | PedSpawn, mode: PropMode, chunk: number) =>
      `${mode === 'ped' ? 'person' : mode === 'car' ? (spawn as CarSpawn).kind : (spawn as PropSpawn).kind}:${chunk}`;
    for (const entry of placements) {
      const key = keyOf(entry.spawn, entry.mode, entry.chunk);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const geometryByKind = new Map<string, THREE.BufferGeometry>();
    const geometryFor = (kind: string) => {
      let geometry = geometryByKind.get(kind);
      if (!geometry) {
        geometry = geometries.get(kind) ?? placeholderGeometry(kind);
        geometryByKind.set(kind, geometry);
      }
      return geometry;
    };
    const makeMesh = (kind: string, capacity: number) => {
      const mesh = new THREE.InstancedMesh(geometryFor(kind), material, capacity);
      // 手机上只有大件才投影，省一半阴影开销
      mesh.castShadow = !mobile || (MODEL_BY_KIND.get(kind)?.size ?? 0) >= 0.7;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    };
    const meshByKey = new Map<string, THREE.InstancedMesh>();
    const mergedByKey = new Map<string, THREE.InstancedMesh>();
    // 每种不动的东西一个全城网格，容量 = 它全部分块加起来
    const mergedCapacity = new Map<string, number>();
    for (const [key, capacity] of counts) {
      if (!key.endsWith(':-1')) {
        const kind = key.slice(0, key.lastIndexOf(':'));
        mergedCapacity.set(kind, (mergedCapacity.get(kind) ?? 0) + capacity);
      }
    }
    for (const [kind, capacity] of mergedCapacity) {
      const merged = makeMesh(kind, capacity);
      merged.frustumCulled = false;
      merged.visible = false;
      mergedByKey.set(kind, merged);
      this.mergedSizes.set(merged, MODEL_BY_KIND.get(kind)?.size ?? 0);
      this.mergedMeshes.push(merged);
    }
    for (const [key, capacity] of counts) {
      const kind = key.slice(0, key.lastIndexOf(':'));
      const chunk = Number(key.slice(key.lastIndexOf(':') + 1));
      const mesh = makeMesh(kind, capacity);
      // 分块网格不交给 three 裁剪（它用包围球，方块太大裁不干净），每帧自己按包围盒判断
      mesh.frustumCulled = false;
      meshByKey.set(key, mesh);
      if (chunk >= 0) {
        this.chunkMeshes.push(mesh);
        this.boxes.set(mesh, new THREE.Box3(new THREE.Vector3(Infinity, -1, Infinity), new THREE.Vector3(-Infinity, 14, -Infinity)));
      }
    }
    const mergedCursor = new Map<string, number>();
    for (let i = 0; i < GRID_COUNT * GRID_COUNT; i++) this.cells.push([]);

    for (const key of counts.keys()) counts.set(key, 0);
    for (const entry of placements) {
      const { spawn, mode, cruise } = entry;
      const key = keyOf(spawn, mode, entry.chunk);
      const kind = key.slice(0, key.lastIndexOf(':'));
      const mesh = meshByKey.get(key)!;
      const definition = MODEL_BY_KIND.get(kind)!;
      const index = counts.get(key)!;
      counts.set(key, index + 1);
      const merged = entry.chunk >= 0 ? mergedByKey.get(kind)! : null;
      const mergedIndex = merged ? mergedCursor.get(kind) ?? 0 : -1;
      if (merged) mergedCursor.set(kind, mergedIndex + 1);
      const item: PropItem = {
        index,
        mesh,
        merged,
        mergedIndex,
        kind,
        size: definition.size,
        points: definition.points,
        mode,
        spawn,
        x: 0,
        y: 0,
        z: 0,
        rot: 0,
        baseScale: mode === 'still' ? (spawn as PropSpawn).scale : 1,
        state: 'idle',
        hole: null,
        fallT: 0,
        offX: 0,
        offZ: 0,
        dirX: 0,
        dirZ: 0,
        swirl: 0,
        tilt: 0,
        shrink: 1,
        speed: 0,
        cruise,
        length: definition.length ?? 0,
        vx: 0,
        vz: 0,
        phase: Math.random() * 6,
        lane: mode === 'car' ? (spawn as CarSpawn).lane : -1,
        s: 0,
        dir: 1,
        axis: 'x',
        fixed: 0,
        targetX: 0,
        targetZ: 0,
        wait: 0,
      };
      this.items.push(item);
      if (item.mode === 'car') this.laneCars[item.lane] ??= [];
      else if (mode === 'still') {
        // 记下每块东西的分布范围，开局后往外放一点当包围盒
        const box = this.boxes.get(mesh)!;
        box.expandByPoint(this.position.set((spawn as PropSpawn).x, 0, (spawn as PropSpawn).z));
      }
      const tints = definition.tints;
      const tint = tints.length > 0 ? this.color.set(tints[Math.max(0, spawn.tint) % tints.length]) : this.color.set('#ffffff');
      mesh.setColorAt(index, tint);
      if (merged) merged.setColorAt(mergedIndex, tint);
      this.resetItem(item);
      this.writeMatrix(item);
    }
    for (const item of this.items) if (item.mode === 'car') this.laneCars[item.lane].push(item);
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    // 包围盒往外放一圈：物件被吞时会朝黑洞滑一段，别让它滑出盒子后被裁掉
    for (const box of this.boxes.values()) box.expandByScalar(16);
  }

  /** 最多多少个绘制调用（画面外的分块会被裁掉，实际更少） */
  get drawCalls(): number {
    return this.meshes.length - this.mergedMeshes.length;
  }

  /** 场上所有东西加起来的三角形数 */
  get triangles(): number {
    let total = 0;
    for (const mesh of this.meshes) {
      if (!mesh.visible) continue;
      const geometry = mesh.geometry;
      total += ((geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3) * mesh.count;
    }
    return Math.round(total);
  }

  /**
   * 每帧告诉它镜头离玩家多远。看得近时画分块网格（画面外的整块不画，省三角形）；
   * 远到整座城都在画面里时改画每种一个的全城网格（省绘制调用）。
   */
  setView(cameraDistance: number): void {
    const merged = cameraDistance >= MERGE_DISTANCE;
    if (merged === this.mergedMode) return;
    this.mergedMode = merged;
    for (const mesh of this.chunkMeshes) mesh.visible = !merged;
    for (const mesh of this.mergedMeshes) {
      const size = this.mergedSizes.get(mesh) ?? 0;
      mesh.visible = merged;
      // 手机上只有大件投影；镜头拉远以后更小的东西也不投了（那么远看不清它们的影子）
      mesh.castShadow = (!this.onMobile || size >= 0.7) && (!merged || size >= FAR_SHADOW_MIN_SIZE);
    }
  }

  /** 每帧按镜头重新判断哪些分块在画面里 */
  cull(camera: THREE.Camera): void {
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.view);
    for (const mesh of this.chunkMeshes) mesh.visible = !this.mergedMode && this.frustum.intersectsBox(this.boxes.get(mesh)!);
  }

  /** 开局：所有东西回到原位 */
  reset(): void {
    for (const item of this.items) {
      this.resetItem(item);
      this.writeMatrix(item);
    }
  }

  private resetItem(item: PropItem): void {
    const spawn = item.spawn;
    item.state = 'idle';
    item.hole = null;
    item.fallT = 0;
    item.tilt = 0;
    item.shrink = 1;
    item.vx = 0;
    item.vz = 0;
    item.speed = 0;
    if (item.mode === 'still') {
      const fixed = spawn as PropSpawn;
      item.x = fixed.x;
      item.z = fixed.z;
      item.rot = fixed.rot;
    } else if (item.mode === 'car') {
      const car = spawn as CarSpawn;
      const lane = this.lanes[car.lane];
      item.s = car.s;
      item.speed = car.speed;
      item.axis = lane.axis;
      item.fixed = lane.fixed;
      item.dir = lane.dir;
      this.placeCar(item);
    } else {
      const ped = spawn as PedSpawn;
      item.x = ped.x;
      item.z = ped.z;
      item.dir = ped.dir;
      item.targetX = ped.x;
      item.targetZ = ped.z;
      item.wait = Math.random() * 2;
      item.rot = Math.random() * Math.PI * 2;
      item.phase = Math.random() * 6;
    }
    item.y = 0;
  }

  // ------------------------------------------------------------ 找东西

  private rebuildGrid(): void {
    for (const cell of this.cells) cell.length = 0;
    for (const item of this.items) {
      if (item.state !== 'idle') continue;
      const cx = Math.floor((item.x - GRID_MIN) / CELL);
      const cz = Math.floor((item.z - GRID_MIN) / CELL);
      if (cx < 0 || cz < 0 || cx >= GRID_COUNT || cz >= GRID_COUNT) continue;
      this.cells[cz * GRID_COUNT + cx].push(item);
    }
  }

  /** 遍历某个点附近的、还没被吞的东西 */
  forEachNear(x: number, z: number, radius: number, visit: (item: PropItem) => void): void {
    const x0 = Math.max(0, Math.floor((x - radius - GRID_MIN) / CELL));
    const x1 = Math.min(GRID_COUNT - 1, Math.floor((x + radius - GRID_MIN) / CELL));
    const z0 = Math.max(0, Math.floor((z - radius - GRID_MIN) / CELL));
    const z1 = Math.min(GRID_COUNT - 1, Math.floor((z + radius - GRID_MIN) / CELL));
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        for (const item of this.cells[cz * GRID_COUNT + cx]) visit(item);
      }
    }
  }

  // ------------------------------------------------------------ 每帧

  update(dt: number, time: number, holes: readonly Hole[]): void {
    this.rebuildGrid();
    for (const hole of holes) {
      if (!hole.active || hole.dying) continue;
      const reach = hole.radius * hole.radius;
      this.forEachNear(hole.x, hole.z, hole.radius, (item) => {
        if (item.state !== 'idle' || item.size > hole.radius * EAT_RATIO) return;
        const dx = item.x - hole.x;
        const dz = item.z - hole.z;
        if (dx * dx + dz * dz <= reach) this.startFall(item, hole);
      });
    }
    for (const item of this.items) {
      if (item.state === 'gone') continue;
      if (item.state === 'falling') this.animateFall(item, dt);
      else if (item.mode === 'car') this.moveCar(item, dt, time);
      else if (item.mode === 'ped') this.movePed(item, dt, holes);
      else continue;
      this.writeMatrix(item);
    }
  }

  private startFall(item: PropItem, hole: Hole): void {
    item.state = 'falling';
    item.fallT = 0;
    item.hole = hole;
    item.offX = item.x - hole.x;
    item.offZ = item.z - hole.z;
    const length = Math.hypot(item.offX, item.offZ) || 1;
    item.dirX = item.offX / length;
    item.dirZ = item.offZ / length;
    item.swirl = (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 1.3);
    this.events.onSwallow?.(item, hole);
  }

  /** 掉进黑洞：绕着洞心转半圈，一边朝洞心滑、一边往下沉、一边变小 */
  private animateFall(item: PropItem, dt: number): void {
    const hole = item.hole;
    if (!hole) {
      item.state = 'gone';
      return;
    }
    item.fallT += dt;
    const duration = 0.55 + item.size * 0.06;
    const p = Math.min(1, item.fallT / duration);
    if (p >= 1) {
      item.state = 'gone';
      return;
    }
    const pull = easeIn(p);
    const angle = item.swirl * pull;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const left = 1 - pull;
    item.x = hole.x + (item.offX * cos - item.offZ * sin) * left;
    item.z = hole.z + (item.offX * sin + item.offZ * cos) * left;
    item.y = -hole.depth * 1.15 * p * p;
    item.tilt = easeIn(Math.min(1, p * 1.4)) * 1.1;
    item.rot += item.swirl * dt * 2;
    item.shrink = p > 0.55 ? 1 - ((p - 0.55) / 0.45) * 0.85 : 1;
  }

  private moveCar(item: PropItem, dt: number, time: number): void {
    let target = item.cruise;

    // 跟车：看同一条车道上最近的前车
    let gap = Infinity;
    for (const other of this.laneCars[item.lane]) {
      if (other === item || other.state !== 'idle') continue;
      // 换算成「我的车头到前车车尾」还有多远
      let ahead = (other.s - item.s) * item.dir - (item.length + other.length) / 2;
      if (ahead < 0) ahead += LOOP * 2;
      if (ahead < gap) gap = ahead;
    }
    if (gap < FOLLOW_NEAR) target = Math.min(target, Math.max(0, (gap - FOLLOW_STOP) * 1.5));

    // 红绿灯：黄灯时已经离停车线很近、还有速度的车直接过，其余的停
    const phase = time % LIGHT_CYCLE;
    const northSouth = item.axis === 'z';
    const green = northSouth ? phase < 9 : phase >= 11 && phase < 20;
    if (!green) {
      const yellow = northSouth ? phase < 11 : phase >= 20;
      const base = roadCenter(0);
      const k = item.dir > 0 ? Math.ceil((item.s + STOP_LINE - base) / PITCH) : Math.floor((item.s - STOP_LINE - base) / PITCH);
      if (k >= 0 && k <= GRID) {
        const toLine = (roadCenter(k) - item.dir * STOP_LINE - item.s) * item.dir - item.length / 2;
        const rushing = yellow && toLine < 8 && item.speed > 2;
        if (toLine > 0 && toLine < 18 && !rushing) target = Math.min(target, Math.max(0, (toLine - 0.3) * 0.9));
      }
    }

    item.speed = damp(item.speed, target, 0.3, dt);
    if (item.speed < 0.04 && target === 0) item.speed = 0;
    item.s += item.dir * item.speed * dt;
    if (item.s > LOOP) item.s -= LOOP * 2;
    else if (item.s < -LOOP) item.s += LOOP * 2;
    this.placeCar(item);
  }

  private placeCar(item: PropItem): void {
    if (item.axis === 'z') {
      item.x = item.fixed;
      item.z = item.s;
      item.rot = item.dir > 0 ? 0 : Math.PI;
    } else {
      item.x = item.s;
      item.z = item.fixed;
      item.rot = item.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  }

  private movePed(item: PropItem, dt: number, holes: readonly Hole[]): void {
    const spawn = item.spawn as PedSpawn;
    let dirX = 0;
    let dirZ = 0;
    let want = item.cruise;

    // 黑洞靠近就跑：离哪个近就躲哪个
    let nearest = Infinity;
    let threat: Hole | null = null;
    for (const hole of holes) {
      if (!hole.active) continue;
      const dx = item.x - hole.x;
      const dz = item.z - hole.z;
      const reach = hole.radius + PANIC_RANGE;
      const distance = dx * dx + dz * dz;
      if (distance < reach * reach && distance < nearest) {
        nearest = distance;
        threat = hole;
      }
    }
    if (threat) {
      const length = Math.sqrt(nearest) || 1;
      dirX = (item.x - threat.x) / length;
      dirZ = (item.z - threat.z) / length;
      want = PANIC_SPEED;
    } else if (spawn.mode === 'sidewalk') {
      // 沿着人行道走，到头折返
      const along = item.axis === 'x' ? item.x : item.z;
      if (along > 168) item.dir = -1;
      else if (along < -168) item.dir = 1;
      dirX = item.axis === 'x' ? item.dir : 0;
      dirZ = item.axis === 'z' ? item.dir : 0;
    } else {
      // 在一块地方里溜达：走到目标点，歇一会儿，再挑个新目标
      item.wait -= dt;
      if (item.wait <= 0) {
        const dx = item.targetX - item.x;
        const dz = item.targetZ - item.z;
        if (dx * dx + dz * dz < 0.25) {
          item.targetX = spawn.minX + Math.random() * (spawn.maxX - spawn.minX);
          item.targetZ = spawn.minZ + Math.random() * (spawn.maxZ - spawn.minZ);
          item.wait = 0.6 + Math.random() * 2.5;
        } else {
          const length = Math.hypot(dx, dz);
          dirX = dx / length;
          dirZ = dz / length;
        }
      }
    }

    item.vx = damp(item.vx, dirX * want, 0.12, dt);
    item.vz = damp(item.vz, dirZ * want, 0.12, dt);
    const nextX = item.x + item.vx * dt;
    const nextZ = item.z + item.vz * dt;
    // 不能跑进海里
    if (isLand(nextX, nextZ)) {
      item.x = nextX;
      item.z = nextZ;
    }
    item.speed = Math.hypot(item.vx, item.vz);
    if (item.speed > 0.05) {
      item.rot += wrapAngle(Math.atan2(item.vx, item.vz) - item.rot) * Math.min(1, dt * 10);
    }
    item.phase += item.speed * 5.5 * dt;
  }

  /** 把一件东西的摆法写进实例矩阵 */
  private writeMatrix(item: PropItem): void {
    const mesh = item.mesh;
    if (item.state === 'gone') {
      // 缩没。位置留在原地，不然包围球会被拉到原点
      this.matrix.makeScale(0, 0, 0).setPosition(item.x, item.y, item.z);
    } else {
      let y = item.y;
      let scale = item.baseScale;
      this.yawQuaternion.setFromAxisAngle(this.up, item.rot);
      if (item.state === 'falling') {
        scale *= item.shrink;
        // 朝洞心歪过去：绕 x 轴让顶朝 +z 倒，绕 z 轴让顶朝 -x 倒
        this.quaternion.setFromEuler(this.tiltEuler.set(item.tilt * item.dirZ, 0, -item.tilt * item.dirX)).multiply(this.yawQuaternion);
      } else if (item.mode === 'ped') {
        // 走路时一颠一颠、左右轻晃
        const step = Math.min(1, item.speed / 1.2);
        y += Math.abs(Math.sin(item.phase)) * 0.07 * step;
        this.quaternion.setFromEuler(this.tiltEuler.set(0.06 * step, Math.sin(item.phase) * 0.1 * step, 0)).multiply(this.yawQuaternion);
      } else {
        this.quaternion.copy(this.yawQuaternion);
      }
      this.position.set(item.x, y, item.z);
      this.scale.set(scale, scale, scale);
      this.matrix.compose(this.position, this.quaternion, this.scale);
    }
    mesh.setMatrixAt(item.index, this.matrix);
    mesh.instanceMatrix.needsUpdate = true;
    if (item.merged) {
      item.merged.setMatrixAt(item.mergedIndex, this.matrix);
      item.merged.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    const disposed = new Set<THREE.BufferGeometry>();
    for (const mesh of this.meshes) {
      if (disposed.has(mesh.geometry)) continue;
      disposed.add(mesh.geometry);
      mesh.geometry.dispose();
    }
  }
}
