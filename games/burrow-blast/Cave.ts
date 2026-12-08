import * as THREE from 'three';
import { RULES, paletteFor, type Palette } from './Rules';

const W = RULES.caveWidth;
const H = RULES.caveHeight;

/** 0 = 空；1 = 砂岩；2 = 花岗岩；255 = 边界硬岩（打不穿） */
const EMPTY = 0;
const STONE = 1;
const GRANITE = 2;
const BEDROCK = 255;
const LAVA = 3;

const STONE_HP = 24;
const GRANITE_HP = 60;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 洞穴：1 米一格的体素网格。
 * 网格负责碰撞与破坏，渲染是一份 InstancedMesh；破坏时只把对应实例缩到 0，不重建网格。
 */
export class Cave {
  readonly width = W;
  readonly height = H;
  readonly group = new THREE.Group();

  private readonly cells = new Uint8Array(W * H);
  private readonly hp = new Uint8Array(W * H);
  private readonly instanceOf = new Int32Array(W * H);
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private palette: Palette = paletteFor(1);
  private used = 0;

  constructor() {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.setAttribute('color', faceShadeAttribute());
    const material = new THREE.MeshStandardMaterial({
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
      vertexColors: true,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, W * H);
    this.mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  /** 生成一层新洞穴。seed 相同则形状相同。 */
  build(layer: number, seed: number): void {
    this.palette = paletteFor(layer);
    const rng = mulberry32(seed);
    this.cells.fill(STONE);

    // 边界两格是硬岩，玩家凿不出去
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) this.cells[y * W + x] = BEDROCK;
      }
    }

    // 一条开阔的横向大洞：上下边界随机起伏，中间基本是空的（原版就是这种简洁地图）
    const topBase = H * 0.72;
    const bottomBase = H * 0.3;
    let wobble = 0;
    for (let x = 2; x < W - 2; x += 1) {
      wobble += (rng() - 0.5) * 0.6;
      wobble = Math.max(-2.2, Math.min(2.2, wobble));
      const top = Math.min(H - 5, topBase + wobble + Math.sin(x * 0.05) * 1.6);
      const bottom = Math.max(4, bottomBase + wobble * 0.6 + Math.sin(x * 0.043 + 2) * 1.4);
      for (let y = Math.floor(bottom); y <= Math.floor(top); y += 1) {
        if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue;
        this.cells[y * W + x] = EMPTY;
      }
    }

    // 洞里只留少量浮岩当掩体，不再做迷宫
    const islands = 5 + Math.floor(rng() * 3);
    for (let i = 0; i < islands; i += 1) {
      const cx = 12 + rng() * (W - 24);
      const cy = bottomBase + 1 + rng() * (topBase - bottomBase - 3);
      const rx = 1.5 + rng() * 2.2;
      const ry = 0.8 + rng() * 1.1;
      const x0 = Math.floor(cx - rx);
      const x1 = Math.ceil(cx + rx);
      const y0 = Math.floor(cy - ry);
      const y1 = Math.ceil(cy + ry);
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (x < 3 || y < 3 || x >= W - 3 || y >= H - 3) continue;
          if (Math.abs(x - cx) <= rx && Math.abs(y - cy) <= ry) this.cells[y * W + x] = STONE;
        }
      }
    }

    // 深层多一点花岗岩：同样是凿，代价更高
    const graniteChance = Math.min(0.45, 0.1 + layer * 0.06);
    for (let y = 2; y < H - 2; y += 1) {
      for (let x = 2; x < W - 2; x += 1) {
        const index = y * W + x;
        if (this.cells[index] !== STONE) continue;
        const exposed = !this.isSolidCell(x - 1, y) || !this.isSolidCell(x + 1, y) || !this.isSolidCell(x, y - 1) || !this.isSolidCell(x, y + 1);
        if (!exposed) continue;
        if (rng() < graniteChance) this.cells[index] = GRANITE;
      }
    }

    // 深层铺岩浆：只填低处、底下是岩、上面是空的格子
    if (layer >= RULES.lavaFromLayer) {
      for (let y = 2; y < Math.floor(H * 0.22); y += 1) {
        for (let x = 2; x < W - 2; x += 1) {
          const index = y * W + x;
          if (this.cells[index] !== EMPTY) continue;
          if (!this.isSolidCell(x, y - 1)) continue;
          if (this.isSolidCell(x, y + 1)) continue;
          if (rng() < RULES.lavaChance) this.cells[index] = LAVA;
        }
      }
    }

    for (let i = 0; i < this.cells.length; i += 1) {
      const cell = this.cells[i];
      this.hp[i] = cell === GRANITE ? GRANITE_HP : cell === STONE ? STONE_HP : cell === BEDROCK ? 255 : 0;
    }

    this.rebuildInstances();
  }

  private rebuildInstances(): void {
    this.instanceOf.fill(-1);
    this.used = 0;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const index = y * W + x;
        const cell = this.cells[index];
        if (cell === EMPTY) continue;
        this.instanceOf[index] = this.used;
        this.dummy.position.set(x + 0.5, y + 0.5, 0);
        // 每块轻微歪一点，整面墙立刻不像瓷砖
        const rot = (((x * 92837111) ^ (y * 689287499)) % 100) / 100;
        this.dummy.rotation.set((rot - 0.5) * 0.09, (rot - 0.5) * 0.12, (rot - 0.5) * 0.07);
        const sizeHash = ((x * 374761393) ^ (y * 668265263)) % 100;
        this.dummy.scale.setScalar(0.95 + (Math.abs(sizeHash) / 100) * 0.06);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(this.used, this.dummy.matrix);
        this.mesh.setColorAt(this.used, this.blockColor(x, y, cell));
        this.used += 1;
      }
    }
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** 露在外面的岩块亮一点，被包住的暗一点，洞穴的体积感就出来了 */
  private blockColor(x: number, y: number, cell: number): THREE.Color {
    if (cell === LAVA) return this.tint.setHex(0xff7a2a).multiplyScalar(1.55);
    const exposed =
      !this.isSolidCell(x - 1, y) || !this.isSolidCell(x + 1, y) || !this.isSolidCell(x, y - 1) || !this.isSolidCell(x, y + 1);
    const base = this.tint.setHex(cell === BEDROCK ? this.palette.rockDark : this.palette.rock);
    const hash = ((x * 73856093) ^ (y * 19349663)) % 1000;
    const jitter = 0.82 + (Math.abs(hash) / 1000) * 0.36;
    const shade = exposed ? 1 : 0.58;
    base.multiplyScalar(jitter * shade);
    return base;
  }

  private isSolidCell(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    const cell = this.cells[y * W + x];
    return cell !== EMPTY && cell !== LAVA;
  }

  /** 这一点是不是岩浆 */
  lavaAt(x: number, y: number): boolean {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) return false;
    return this.cells[cy * W + cx] === LAVA;
  }

  solidAt(x: number, y: number): boolean {
    return this.isSolidCell(Math.floor(x), Math.floor(y));
  }

  /** 一个有半宽半高的盒子是否和岩块重叠 */
  boxHits(x: number, y: number, halfW: number, halfH: number): boolean {
    const x0 = Math.floor(x - halfW);
    const x1 = Math.floor(x + halfW);
    const y0 = Math.floor(y - halfH);
    const y1 = Math.floor(y + halfH);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        if (this.isSolidCell(cx, cy)) return true;
      }
    }
    return false;
  }

  /** 半径 r 的圆是否完全没有岩块（用来挑刷怪点） */
  isFree(x: number, y: number, r: number): boolean {
    if (this.solidAt(x, y)) return false;
    if (this.lavaAt(x, y) || this.lavaAt(x, y - 0.6)) return false;
    const steps = 8;
    for (let i = 0; i < steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      if (this.solidAt(x + Math.cos(a) * r, y + Math.sin(a) * r)) return false;
    }
    return true;
  }

  /** 对某格造成伤害，返回这一格是否被打穿 */
  damageAt(cx: number, cy: number, amount: number): boolean {
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) return false;
    const index = cy * W + cx;
    const cell = this.cells[index];
    if (cell === EMPTY || cell === BEDROCK || cell === LAVA) return false;
    const next = this.hp[index] - amount;
    if (next > 0) {
      this.hp[index] = next;
      return false;
    }
    this.hp[index] = 0;
    this.cells[index] = EMPTY;
    this.hideInstance(index);
    return true;
  }

  private hideInstance(index: number): void {
    const slot = this.instanceOf[index];
    if (slot < 0) return;
    this.dummy.position.set(0, 0, 0);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(slot, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** 在中间清出一块空腔（Boss 场地）。边界硬岩不动，返回清掉多少块 */
  clearArea(cx: number, cy: number, halfW: number, halfH: number): number {
    const x0 = Math.max(2, Math.floor(cx - halfW));
    const x1 = Math.min(W - 3, Math.ceil(cx + halfW));
    const y0 = Math.max(2, Math.floor(cy - halfH));
    const y1 = Math.min(H - 3, Math.ceil(cy + halfH));
    let cleared = 0;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const index = y * W + x;
        if (this.cells[index] === EMPTY || this.cells[index] === BEDROCK || this.cells[index] === LAVA) continue;
        this.cells[index] = EMPTY;
        this.hp[index] = 0;
        this.hideInstance(index);
        cleared += 1;
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    return cleared;
  }

  /** 在一条水平带上补齐地板（Boss 场地用）：空的补成砂岩，已有的不动 */
  fillFloor(x0: number, x1: number, y: number): void {
    const left = Math.max(2, Math.floor(x0));
    const right = Math.min(W - 3, Math.ceil(x1));
    const row = Math.max(2, Math.min(H - 3, Math.floor(y)));
    for (let x = left; x <= right; x += 1) {
      const index = row * W + x;
      if (this.cells[index] !== EMPTY) continue;
      this.cells[index] = STONE;
      this.hp[index] = STONE_HP;
      const slot = this.used;
      if (slot >= W * H) continue;
      this.instanceOf[index] = slot;
      this.dummy.position.set(x + 0.5, row + 0.5, 0);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.97);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(slot, this.dummy.matrix);
      this.mesh.setColorAt(slot, this.blockColor(x, row, STONE));
      this.used += 1;
    }
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** 还剩多少块岩（调试与后续「破坏进度」用） */
  remainingBlocks(): number {
    let count = 0;
    for (let i = 0; i < this.cells.length; i += 1) if (this.cells[i] !== EMPTY) count += 1;
    return count;
  }

  /** 玩家出生点：左边靠前的一段空腔，脚下有岩块 */
  spawnPoint(): { x: number; y: number } {
    // 必须落在真空间里：脚下有岩、半径 1.6 米内全空、头顶三格还有空
    for (let x = 4; x < 40; x += 1) {
      for (let y = 4; y < H - 6; y += 1) {
        if (!this.isSolidCell(x, y - 1)) continue;
        if (!this.isFree(x + 0.5, y + 0.6, 1.6)) continue;
        if (this.isSolidCell(x, y + 3) || this.isSolidCell(x - 1, y + 3) || this.isSolidCell(x + 1, y + 3)) continue;
        if (this.isSolidCell(x - 1, y + 1) || this.isSolidCell(x + 1, y + 1)) continue;
        return { x: x + 0.5, y: y + 0.6 };
      }
    }
    // 兜底：找全图最大的空洞中心
    for (let x = 4; x < W - 4; x += 1) {
      for (let y = 4; y < H - 6; y += 1) {
        if (this.isFree(x + 0.5, y + 0.5, 2)) return { x: x + 0.5, y: y + 0.5 };
      }
    }
    return { x: 6, y: 20 };
  }

  /** 在玩家周围找一个空位刷怪 */
  findSpawnNear(x: number, y: number, minDist: number, maxDist: number, radius: number, rng: () => number): { x: number; y: number } | null {
    for (let i = 0; i < 40; i += 1) {
      const angle = rng() * Math.PI * 2;
      const dist = minDist + rng() * (maxDist - minDist);
      const px = Math.max(3, Math.min(W - 3, x + Math.cos(angle) * dist));
      const py = Math.max(3, Math.min(H - 3, y + Math.sin(angle) * dist));
      if (this.isFree(px, py, radius)) return { x: px, y: py };
    }
    return null;
  }

  /** 找一块玩家附近的岩壁内部，给钻头蠕虫从里面钻出来用 */
  findRockNear(x: number, y: number, minDist: number, maxDist: number, rng: () => number): { x: number; y: number } | null {
    for (let i = 0; i < 50; i += 1) {
      const angle = rng() * Math.PI * 2;
      const dist = minDist + rng() * (maxDist - minDist);
      const px = Math.max(4, Math.min(W - 4, x + Math.cos(angle) * dist));
      const py = Math.max(4, Math.min(H - 4, y + Math.sin(angle) * dist));
      const cx = Math.floor(px);
      const cy = Math.floor(py);
      if (this.isSolidCell(cx, cy) && this.isSolidCell(cx - 1, cy) && this.isSolidCell(cx + 1, cy)) {
        return { x: cx + 0.5, y: cy + 0.5 };
      }
    }
    return null;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.group.clear();
  }
}


/**
 * 盒子六个面的明暗系数：顶面亮、侧面中、底面暗。
 * 和每个实例自己的颜色相乘，一列方块立刻有体积感，不用加光照贴图。
 */
function faceShadeAttribute(): THREE.BufferAttribute {
  // BoxGeometry 的面顺序：+X, -X, +Y, -Y, +Z, -Z，每面 4 个顶点
  const shades = [0.86, 0.86, 1.08, 0.68, 1.0, 0.9];
  const values = new Float32Array(24 * 3);
  for (let face = 0; face < 6; face += 1) {
    const shade = shades[face];
    for (let v = 0; v < 4; v += 1) {
      const i = (face * 4 + v) * 3;
      values[i] = shade;
      values[i + 1] = shade;
      values[i + 2] = shade;
    }
  }
  return new THREE.BufferAttribute(values, 3);
}
