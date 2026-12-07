import * as THREE from 'three';
import { buildingPoints, buildingSize, type BuildingSpawn } from './City';
import type { Hole } from './Hole';
import { EAT_RATIO } from './Rules';
import { bake, easeIn } from './util';

/**
 * 全城的楼。用几种 InstancedMesh：
 * - 楼块：一个单位立方体，靠实例矩阵拉成任意大小的楼，窗和屋顶在材质里算
 * - 附加件：屋顶、雨篷、栅栏、空调……挂在某栋楼上，楼倒的时候跟着走
 *
 * 挡在镜头和玩家之间的楼要淡出。一个 InstancedMesh 里实例是按序号画的，
 * 所以把淡出的楼（和它的附加件）换到序号最大的那一段去，半透明的就不会压住后面实的。
 */

/** 挡视线的楼淡到多透明 */
const FADE_ALPHA = 0.22;

type PieceKind = 'box' | 'prism' | 'cylinder';
const PIECE_ORDER: readonly PieceKind[] = ['box', 'prism', 'cylinder'];

interface Item {
  readonly index: number;
  readonly spawn: BuildingSpawn;
  /** 在楼块网格里的序号 */
  slot: number;
  /** 每个附加件在自己那种网格里的序号 */
  readonly pieceSlots: number[];
  /** 附加件相对楼底中心的摆法 */
  readonly locals: THREE.Matrix4[];
  readonly size: number;
  readonly points: number;
  state: 'idle' | 'falling' | 'gone';
  fallT: number;
  fallDuration: number;
  /** 楼底朝洞心滑过去 */
  fallX: number;
  fallZ: number;
  /** 朝洞心的方向，楼顶往这边倒 */
  dirX: number;
  dirZ: number;
  yaw: number;
}

/** 附加件网格里的一个槽位归谁 */
interface PieceOwner {
  readonly item: Item;
  readonly piece: number;
}

/** 三角棱柱：底边 1 × 1，高 1，屋脊沿 z 轴 */
function prismGeometry(): THREE.BufferGeometry {
  const a = [-0.5, 0, -0.5];
  const b = [0.5, 0, -0.5];
  const c = [0.5, 0, 0.5];
  const d = [-0.5, 0, 0.5];
  const e = [0, 1, -0.5];
  const f = [0, 1, 0.5];
  const k = Math.hypot(1, 0.5);
  const faces: Array<[number[], number[], number[], number[]]> = [
    [b, c, f, [1 / k, 0.5 / k, 0]],
    [b, f, e, [1 / k, 0.5 / k, 0]],
    [d, a, e, [-1 / k, 0.5 / k, 0]],
    [d, e, f, [-1 / k, 0.5 / k, 0]],
    [c, d, f, [0, 0, 1]],
    [a, b, e, [0, 0, -1]],
  ];
  const positions: number[] = [];
  const normals: number[] = [];
  for (const [p0, p1, p2, normal] of faces) {
    const u = p1.map((value, index) => value - p0[index]);
    const v = p2.map((value, index) => value - p0[index]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const facing = cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2];
    const triangle = facing >= 0 ? [p0, p1, p2] : [p0, p2, p1];
    for (const point of triangle) {
      positions.push(...point);
      normals.push(...normal);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

/** 附加件的单位几何体：全部顶点都是可染色的白色，颜色来自实例 */
function tintableWhite(geometry: THREE.BufferGeometry) {
  return bake([{ geometry, matrix: new THREE.Matrix4(), color: new THREE.Color('#ffffff'), roughness: 0.85, tintable: true }]);
}

function pieceLocal(piece: BuildingSpawn['pieces'][number]): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(piece.x, piece.y, piece.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(piece.rx, piece.ry, piece.rz)),
    new THREE.Vector3(piece.sx, piece.sy, piece.sz),
  );
}

export interface BuildingEvents {
  /** 一栋楼开始掉进黑洞 */
  readonly onSwallow?: (building: BuildingSpawn, hole: Hole) => void;
}

export class Buildings {
  readonly group = new THREE.Group();
  readonly count: number;
  private readonly mesh: THREE.InstancedMesh;
  /** 每种附加件一个网格，下标和 PIECE_ORDER 对应 */
  private readonly pieceMeshes: THREE.InstancedMesh[] = [];
  private readonly pieceFade: THREE.InstancedBufferAttribute[] = [];
  private readonly pieceOwners: Array<Array<PieceOwner | undefined>> = [];
  private readonly pieceUsed: Record<PieceKind, number> = { box: 0, prism: 0, cylinder: 0 };
  /** 每种附加件网格里，末尾这一段槽位是淡出的 */
  private readonly pieceFaded: Record<PieceKind, number> = { box: 0, prism: 0, cylinder: 0 };
  private readonly items: Item[] = [];
  /** 槽位 → 楼的序号 */
  private readonly bySlot: number[] = [];
  /** 末尾这一段槽位里的楼是淡出的 */
  private fadedCount = 0;
  private readonly fading: Uint8Array;
  private readonly aRoof: THREE.InstancedBufferAttribute;
  private readonly aStyle: THREE.InstancedBufferAttribute;
  private readonly events: BuildingEvents;

  private readonly matrix = new THREE.Matrix4();
  private readonly transform = new THREE.Matrix4();
  private readonly scale = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly yawQuaternion = new THREE.Quaternion();
  private readonly position = new THREE.Vector3();
  private readonly unit = new THREE.Vector3(1, 1, 1);
  private readonly shrink = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly temp = new THREE.Matrix4();
  private readonly color = new THREE.Color();

  constructor(spawns: readonly BuildingSpawn[], material: THREE.Material, pieceMaterial: THREE.Material, events: BuildingEvents) {
    this.events = events;
    this.count = spawns.length;
    this.fading = new Uint8Array(this.count);

    const unitCube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    this.mesh = new THREE.InstancedMesh(unitCube, material, Math.max(1, this.count));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.aRoof = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, this.count) * 3), 3);
    this.aStyle = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, this.count) * 4), 4);
    this.aRoof.setUsage(THREE.DynamicDrawUsage);
    this.aStyle.setUsage(THREE.DynamicDrawUsage);
    unitCube.setAttribute('aRoof', this.aRoof);
    unitCube.setAttribute('aStyle', this.aStyle);
    this.group.add(this.mesh);

    // 先数每种附加件各有多少个，再按数开池子
    const counts: Record<PieceKind, number> = { box: 0, prism: 0, cylinder: 0 };
    for (const spawn of spawns) {
      for (const piece of spawn.pieces) counts[piece.shape]++;
    }
    const geometries: Record<PieceKind, THREE.BufferGeometry> = {
      box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      prism: prismGeometry(),
      cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 16).translate(0, 0.5, 0),
    };
    const cursor: Record<PieceKind, number> = { box: 0, prism: 0, cylinder: 0 };
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    PIECE_ORDER.forEach((kind, index) => {
      const capacity = Math.max(1, counts[kind]);
      const geometry = tintableWhite(geometries[kind]);
      const fade = new THREE.InstancedBufferAttribute(new Float32Array(capacity).fill(1), 1);
      fade.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aFade', fade);
      const mesh = new THREE.InstancedMesh(geometry, pieceMaterial, capacity);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // 没用到的槽位缩成 0，免得原点上多出一个方块
      for (let i = 0; i < capacity; i++) mesh.setMatrixAt(i, zero);
      this.pieceMeshes[index] = mesh;
      this.pieceFade[index] = fade;
      this.pieceOwners[index] = new Array<PieceOwner | undefined>(capacity);
      this.group.add(mesh);
    });

    spawns.forEach((spawn, index) => {
      const item: Item = {
        index,
        spawn,
        slot: index,
        pieceSlots: [],
        locals: [],
        size: buildingSize(spawn.category),
        points: buildingPoints(spawn.category),
        state: 'idle',
        fallT: 0,
        fallDuration: 1,
        fallX: 0,
        fallZ: 0,
        dirX: 0,
        dirZ: 0,
        yaw: 0,
      };
      spawn.pieces.forEach((piece, pieceIndex) => {
        const kind = piece.shape;
        const slot = cursor[kind]++;
        item.pieceSlots.push(slot);
        item.locals.push(pieceLocal(piece));
        this.pieceOwners[PIECE_ORDER.indexOf(kind)][slot] = { item, piece: pieceIndex };
        this.pieceMeshes[PIECE_ORDER.indexOf(kind)].setColorAt(slot, this.color.set(piece.color));
      });
      this.items.push(item);
      this.bySlot.push(index);
      this.mesh.setColorAt(index, this.color.set(spawn.wall));
      this.color.set(spawn.roof);
      this.aRoof.setXYZ(index, this.color.r, this.color.g, this.color.b);
      this.aStyle.setXYZW(index, spawn.style, spawn.seed, 1, 1);
    });
    this.pieceUsed.box = cursor.box;
    this.pieceUsed.prism = cursor.prism;
    this.pieceUsed.cylinder = cursor.cylinder;
    this.reset();
  }

  /** 开局：所有楼回到原位 */
  reset(): void {
    for (const item of this.items) {
      item.state = 'idle';
      item.fallT = 0;
      this.place(item, 0, 0, 0, 0, 0, 1);
    }
    this.fadedCount = 0;
    this.fading.fill(0);
    for (const item of this.items) this.aStyle.setW(item.slot, 1);
    PIECE_ORDER.forEach((kind, index) => {
      this.pieceFaded[kind] = 0;
      this.pieceFade[index].array.fill(1);
    });
    this.upload();
  }

  private upload(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.aRoof.needsUpdate = true;
    this.aStyle.needsUpdate = true;
    for (const mesh of this.pieceMeshes) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    for (const fade of this.pieceFade) fade.needsUpdate = true;
  }

  /**
   * 把一栋楼摆好：先绕楼底转身和倾斜，再挪位置；scale 为 0 时整栋楼消失。
   * 楼块 = 这个变换 × 长宽高；附加件 = 这个变换 × 它自己的摆法。
   */
  private place(item: Item, offsetX: number, offsetY: number, offsetZ: number, tilt: number, yaw: number, scale: number): void {
    const { spawn } = item;
    this.position.set(spawn.x + offsetX, offsetY, spawn.z + offsetZ);
    if (tilt === 0 && yaw === 0) {
      this.quaternion.identity();
    } else {
      // 楼顶朝洞心倒：转轴和「朝洞心的方向」垂直
      this.yawQuaternion.setFromAxisAngle(this.up, yaw);
      this.quaternion.setFromAxisAngle(this.axis.set(item.dirZ, 0, -item.dirX), tilt).multiply(this.yawQuaternion);
    }
    this.transform.compose(this.position, this.quaternion, this.unit);
    this.scale.makeScale(spawn.w * scale, spawn.h * scale, spawn.d * scale);
    this.matrix.multiplyMatrices(this.transform, this.scale);
    this.mesh.setMatrixAt(item.slot, this.matrix);
    this.shrink.set(scale, scale, scale);
    for (let i = 0; i < item.locals.length; i++) {
      const piece = spawn.pieces[i];
      this.temp.multiplyMatrices(this.transform, item.locals[i]);
      if (scale !== 1) this.temp.scale(this.shrink);
      this.pieceMeshes[PIECE_ORDER.indexOf(piece.shape)].setMatrixAt(item.pieceSlots[i], this.temp);
    }
  }

  /** 遍历某个点附近的楼（含正在倒的） */
  near(x: number, z: number, radius: number, visit: (item: Item) => void): void {
    const reach = (radius + 14) * (radius + 14);
    for (const item of this.items) {
      if (item.state === 'gone') continue;
      const dx = item.spawn.x - x;
      const dz = item.spawn.z - z;
      if (dx * dx + dz * dz < reach) visit(item);
    }
  }

  /** 这个黑洞挪到 (x, z) 会不会顶在吞不动的楼上。AI 绕楼时用它探路。 */
  blocked(hole: Hole, x: number, z: number): boolean {
    const limit = hole.radius * EAT_RATIO;
    let hit = false;
    this.near(x, z, hole.radius, (item) => {
      if (hit || item.state !== 'idle' || item.size <= limit) return;
      // 圆心到矩形的最近距离，小于半径就是顶着
      const dx = Math.max(0, Math.abs(x - item.spawn.x) - item.spawn.w / 2);
      const dz = Math.max(0, Math.abs(z - item.spawn.z) - item.spawn.d / 2);
      hit = dx * dx + dz * dz < hole.radius * hole.radius;
    });
    return hit;
  }

  /**
   * 黑洞从楼底下经过：吞得动的掉进去，吞不动的把黑洞挡在外面。
   * 每个黑洞每帧调一次。
   */
  collide(hole: Hole): void {
    this.near(hole.x, hole.z, hole.radius, (item) => {
      if (item.state !== 'idle') return;
      const { spawn } = item;
      const rx = hole.x - spawn.x;
      const rz = hole.z - spawn.z;
      if (item.size <= hole.radius * EAT_RATIO) {
        if (rx * rx + rz * rz < hole.radius * hole.radius) this.startFall(item, hole);
        return;
      }
      // 圆和矩形：把圆心推到矩形外
      const halfW = spawn.w / 2;
      const halfD = spawn.d / 2;
      const pushX = rx - THREE.MathUtils.clamp(rx, -halfW, halfW);
      const pushZ = rz - THREE.MathUtils.clamp(rz, -halfD, halfD);
      const distance = Math.hypot(pushX, pushZ);
      if (distance >= hole.radius) return;
      if (distance > 1e-4) {
        const target = (hole.radius - distance) / distance;
        hole.x += pushX * target;
        hole.z += pushZ * target;
        return;
      }
      // 圆心在楼里：朝最近的那条边推出去
      const toEdgeX = halfW - Math.abs(rx);
      const toEdgeZ = halfD - Math.abs(rz);
      if (toEdgeX < toEdgeZ) hole.x = spawn.x + Math.sign(rx || 1) * (halfW + hole.radius);
      else hole.z = spawn.z + Math.sign(rz || 1) * (halfD + hole.radius);
    });
  }

  private startFall(item: Item, hole: Hole): void {
    item.state = 'falling';
    item.fallT = 0;
    item.fallDuration = 0.9 + item.size * 0.07;
    item.fallX = hole.x;
    item.fallZ = hole.z;
    const dx = hole.x - item.spawn.x;
    const dz = hole.z - item.spawn.z;
    const length = Math.hypot(dx, dz) || 1;
    item.dirX = dx / length;
    item.dirZ = dz / length;
    item.yaw = (Math.random() * 2 - 1) * 0.5;
    this.events.onSwallow?.(item.spawn, hole);
  }

  update(dt: number): void {
    let touched = false;
    for (const item of this.items) {
      if (item.state !== 'falling') continue;
      touched = true;
      item.fallT += dt;
      const p = Math.min(1, item.fallT / item.fallDuration);
      if (p >= 1) {
        item.state = 'gone';
        this.place(item, 0, -80, 0, 0, 0, 0.0001);
        continue;
      }
      const slide = easeIn(p);
      const sink = (0.6 + item.size * 0.85) * p * p;
      const tilt = easeIn(Math.min(1, p * 1.5)) * 0.8;
      const shrink = p > 0.7 ? 1 - ((p - 0.7) / 0.3) * 0.7 : 1;
      this.place(item, (item.fallX - item.spawn.x) * slide, -sink, (item.fallZ - item.spawn.z) * slide, tilt, item.yaw * p * 2, shrink);
    }
    if (touched) {
      this.mesh.instanceMatrix.needsUpdate = true;
      for (const mesh of this.pieceMeshes) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------ 遮挡淡出

  /** 交换两栋楼的槽位：矩阵、颜色、屋顶色、样式全部跟着走 */
  private swap(first: Item, second: Item): void {
    const a = first.slot;
    const b = second.slot;
    const matrix = this.mesh.instanceMatrix.array as Float32Array;
    const color = this.mesh.instanceColor?.array as Float32Array | undefined;
    for (let i = 0; i < 16; i++) swapFloat(matrix, a * 16 + i, b * 16 + i);
    if (color) for (let i = 0; i < 3; i++) swapFloat(color, a * 3 + i, b * 3 + i);
    for (let i = 0; i < 3; i++) swapFloat(this.aRoof.array as Float32Array, a * 3 + i, b * 3 + i);
    for (let i = 0; i < 4; i++) swapFloat(this.aStyle.array as Float32Array, a * 4 + i, b * 4 + i);
    first.slot = b;
    second.slot = a;
    this.bySlot[a] = second.index;
    this.bySlot[b] = first.index;
  }

  /** 交换同一种附加件网格里的两个槽位 */
  private swapPiece(kind: number, a: number, b: number): void {
    const mesh = this.pieceMeshes[kind];
    const matrix = mesh.instanceMatrix.array as Float32Array;
    const color = mesh.instanceColor?.array as Float32Array | undefined;
    const fade = this.pieceFade[kind].array as Float32Array;
    for (let i = 0; i < 16; i++) swapFloat(matrix, a * 16 + i, b * 16 + i);
    if (color) for (let i = 0; i < 3; i++) swapFloat(color, a * 3 + i, b * 3 + i);
    swapFloat(fade, a, b);
    const owners = this.pieceOwners[kind];
    const ownerA = owners[a];
    const ownerB = owners[b];
    owners[a] = ownerB;
    owners[b] = ownerA;
    if (ownerA) ownerA.item.pieceSlots[ownerA.piece] = b;
    if (ownerB) ownerB.item.pieceSlots[ownerB.piece] = a;
  }

  /** 让一个附加件淡出 / 恢复：把它换到自己那种网格的末尾（或开头）那一段 */
  private setPieceFade(item: Item, piece: number, faded: boolean): void {
    const shape = item.spawn.pieces[piece].shape;
    const kind = PIECE_ORDER.indexOf(shape);
    const boundary = this.pieceUsed[shape] - this.pieceFaded[shape];
    let slot = item.pieceSlots[piece];
    if (faded) {
      if (slot >= boundary) return;
      if (slot !== boundary - 1) {
        this.swapPiece(kind, slot, boundary - 1);
        slot = boundary - 1;
      }
      this.pieceFaded[shape]++;
      this.pieceFade[kind].setX(slot, FADE_ALPHA);
    } else {
      if (slot < boundary) return;
      if (slot !== boundary) {
        this.swapPiece(kind, slot, boundary);
        slot = boundary;
      }
      this.pieceFaded[shape]--;
      this.pieceFade[kind].setX(slot, 1);
    }
  }

  private setFade(item: Item, faded: boolean): void {
    const boundary = this.count - this.fadedCount;
    if (faded) {
      const other = this.items[this.bySlot[boundary - 1]];
      if (other !== item) this.swap(item, other);
      this.fadedCount++;
      this.aStyle.setW(item.slot, FADE_ALPHA);
    } else {
      const other = this.items[this.bySlot[boundary]];
      if (other !== item) this.swap(item, other);
      this.fadedCount--;
      this.aStyle.setW(item.slot, 1);
    }
    for (let piece = 0; piece < item.locals.length; piece++) this.setPieceFade(item, piece, faded);
  }

  /**
   * 挡在镜头和玩家之间的楼淡出。镜头在玩家南边斜着往下看（俯角固定），
   * 所以只有「在玩家南边、楼顶高过视线」的楼会挡住玩家：
   * 离玩家 s 米的东西，高度超过 s × 俯角斜率就会挡住。
   */
  updateFade(hole: Hole, cameraHeight: number, cameraDistance: number): void {
    const slope = cameraHeight / cameraDistance;
    let changed = false;
    this.near(hole.x, hole.z + cameraDistance * 0.5, cameraDistance * 0.5, (item) => {
      if (item.state !== 'idle') return;
      const { spawn } = item;
      const south = Math.max(0, spawn.z - spawn.d / 2 - hole.z);
      const overlaps = Math.abs(spawn.x - hole.x) < spawn.w / 2 + hole.radius * 0.85;
      const should = south < cameraDistance && spawn.h > south * slope && overlaps ? 1 : 0;
      if (this.fading[item.index] === should) return;
      this.fading[item.index] = should;
      this.setFade(item, should === 1);
      changed = true;
    });
    if (changed) this.upload();
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    for (const mesh of this.pieceMeshes) mesh.geometry.dispose();
  }
}

function swapFloat(array: Float32Array, a: number, b: number): void {
  const value = array[a];
  array[a] = array[b];
  array[b] = value;
}
