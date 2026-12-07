import * as THREE from 'three';
import { tintCount } from './Models';
import { GeoBuilder, chance, pick, range, rng, SURFACE, type Random } from './util';

/**
 * 程序生成的海岛小城。布局用固定的种子，所以每次打开都是同一座城；
 * 行人和车流的起点、小物件的细节每次可以不同。
 *
 * 坐标：x 向东，z 向南，y 向上，单位米。镜头在玩家南边往北看。
 *
 *   8×8 个街区，每块 30 米见方，垫高 12 厘米（带路缘），外面一圈 2 米人行道
 *   街区之间 12 米：8 米柏油 + 两侧各 2 米人行道
 *   道路网外沿 ±174，再往外 26 米沙滩，到 ±200 是海岸线，四个角切掉
 */

export const BLOCK = 30;
export const CORRIDOR = 12;
export const PITCH = BLOCK + CORRIDOR;
export const GRID = 8;
export const ORIGIN = -174;
export const CORE = 174;
export const SHORE = 200;
export const CURB = 0.12;
/**
 * 叠在街区地面上的第二层、第三层要抬高一点。画在同一个高度的两个面会抢深度（z-fighting），
 * 看起来像半透明、带放射状的斑纹。每层 1 厘米，肉眼看不出高低差；
 * 黑洞的发光环（见 Hole.ts）要抬到最高的一层之上。
 */
const ON_PAD = CURB + 0.01;
const ON_LAWN = CURB + 0.02;
const ON_TOP = CURB + 0.03;
export const ROAD_HALF = 4;
/** 车道中心离道路中线多远 */
export const LANE_OFFSET = 2;
/** 人行道的中线离道路中线多远 */
export const WALK_OFFSET = 5;

/** 第 i 排 / 列街区的西北角 */
export function blockStart(i: number): number {
  return ORIGIN + CORRIDOR + i * PITCH;
}

/** 第 k 条道路的中线（k = 0..8，含外圈） */
export function roadCenter(k: number): number {
  return ORIGIN + CORRIDOR / 2 + k * PITCH;
}

/** 这一点在不在岛上。岛是切掉四个角的八边形。 */
export function isLand(x: number, z: number): boolean {
  const a = Math.abs(x);
  const b = Math.abs(z);
  return a <= SHORE - 3 && b <= SHORE - 3 && a + b <= 2 * SHORE - 28;
}

/** 离海岸线多远：岛上为负，海里为正 */
export function shoreDistance(x: number, z: number): number {
  const a = Math.abs(x);
  const b = Math.abs(z);
  return Math.max(a - (SHORE - 3), b - (SHORE - 3), (a + b - (2 * SHORE - 28)) / Math.SQRT2);
}

export type BlockType = 'plaza' | 'downtown' | 'tower' | 'oldtown' | 'residential' | 'park' | 'beach' | 'market' | 'lot';

/** 一行一个字符串，北到南。p 公园、o 老城、d 商业区、T 高塔、r 住宅、P 出生广场、m 市场、b 沙滩、l 停车场 */
const LAYOUT: readonly string[] = [
  'poddddol',
  'oodddTom',
  'roodPmob',
  'rroomopb',
  'proorrrb',
  'rprrrrlb',
  'rrrlrrbb',
  'rrrrrbbb',
];

const TYPE_BY_LETTER: Readonly<Record<string, BlockType>> = {
  p: 'park',
  o: 'oldtown',
  d: 'downtown',
  T: 'tower',
  r: 'residential',
  P: 'plaza',
  m: 'market',
  b: 'beach',
  l: 'lot',
};

export interface Block {
  readonly row: number;
  readonly col: number;
  readonly x0: number;
  readonly z0: number;
  readonly cx: number;
  readonly cz: number;
  readonly type: BlockType;
}

export interface PropSpawn {
  readonly kind: string;
  readonly x: number;
  readonly z: number;
  /** 绕竖直轴的转角，弧度 */
  readonly rot: number;
  /** 配色的序号，-1 表示不染色 */
  readonly tint: number;
  readonly scale: number;
}

export type PieceShape = 'box' | 'prism' | 'cylinder';

/** 楼顶上和楼旁边的附加件（屋顶、雨篷、栅栏、空调、停机坪）。坐标相对楼底中心。 */
export interface RoofPiece {
  readonly shape: PieceShape;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly rx: number;
  readonly ry: number;
  readonly rz: number;
  readonly color: string;
}

export type BuildingCategory = 'hut' | 'low' | 'mid' | 'tower' | 'skyscraper';

/** 0 = 砖墙小楼（一排排的窗、一层是店面），1 = 玻璃幕墙 */
export type BuildingStyle = 0 | 1;

export interface BuildingSpawn {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly style: BuildingStyle;
  readonly category: BuildingCategory;
  readonly wall: string;
  readonly roof: string;
  readonly seed: number;
  readonly pieces: readonly RoofPiece[];
}

export interface Lane {
  /** 沿哪个轴开：'z' 表示南北向 */
  readonly axis: 'x' | 'z';
  /** 另一个轴上的坐标 */
  readonly fixed: number;
  readonly dir: 1 | -1;
}

export interface CarSpawn {
  readonly kind: string;
  readonly lane: number;
  /** 沿行驶方向的位置（世界坐标） */
  readonly s: number;
  readonly tint: number;
  readonly speed: number;
}

export interface PedSpawn {
  readonly x: number;
  readonly z: number;
  /** sidewalk：沿人行道走；free：在街区里随便走 */
  readonly mode: 'sidewalk' | 'free';
  readonly axis: 'x' | 'z';
  readonly dir: 1 | -1;
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;
  readonly tint: number;
  readonly speed: number;
}

interface Rect {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
}

const PAL = {
  asphalt: new THREE.Color('#565a60'),
  pavement: new THREE.Color('#d9cdb8'),
  curb: new THREE.Color('#bdb4a3'),
  paint: new THREE.Color('#f1e9c9'),
  lawn: new THREE.Color('#74c45a'),
  sand: new THREE.Color('#f1dfa8'),
  stone: new THREE.Color('#e6d9c0'),
  stoneWarm: new THREE.Color('#d9c49c'),
  path: new THREE.Color('#eadfbe'),
  water: new THREE.Color('#58d6d0'),
  wood: new THREE.Color('#b98a5b'),
  manhole: new THREE.Color('#44484e'),
} as const;

const WALLS = ['#f3e7cf', '#d9744a', '#3aa6a0', '#ef8f7a', '#e8b84a', '#faf6ee', '#7fa7c9', '#e9dcc0', '#c96a52'] as const;
const GLASS_WALLS = ['#eef3f6', '#dfe9ef', '#e8f1f0', '#f1ece2', '#dce8f2'] as const;
const ROOFS = ['#c0553a', '#4a5160', '#2f7f78', '#8a5a44', '#6b6f78'] as const;
const AWNINGS = ['#e6453c', '#2fb3a3', '#f2b531', '#8a5cd6', '#ff9f43', '#3a7bd5'] as const;
const TOWELS = ['#ff6b6b', '#ffd93d', '#4dabf7', '#8ce99a', '#f78fb3', '#ffffff'] as const;
const POOL = new THREE.Color('#4fc3e8');

const CATEGORY: Readonly<Record<BuildingCategory, { readonly size: number; readonly points: number }>> = {
  hut: { size: 3.5, points: 40 },
  low: { size: 5.5, points: 80 },
  mid: { size: 7.4, points: 150 },
  tower: { size: 8.5, points: 220 },
  skyscraper: { size: 13, points: 600 },
};

export function buildingSize(category: BuildingCategory): number {
  return CATEGORY[category].size;
}

export function buildingPoints(category: BuildingCategory): number {
  return CATEGORY[category].points;
}

const makePiece = (shape: PieceShape, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, rx = 0, ry = 0, rz = 0): RoofPiece => ({ shape, x, y, z, sx, sy, sz, rx, ry, rz, color });

/** 坡屋顶：屋脊沿着较长的一边，带一点出檐 */
function pitchedRoof(w: number, d: number, h: number, roofHeight: number, color: string): RoofPiece {
  const over = 0.45;
  return w >= d
    ? makePiece('prism', 0, h, 0, d + over * 2, roofHeight, w + over * 2, color, 0, Math.PI / 2, 0)
    : makePiece('prism', 0, h, 0, w + over * 2, roofHeight, d + over * 2, color);
}

export class City {
  readonly blocks: Block[] = [];
  readonly props: PropSpawn[] = [];
  readonly buildings: BuildingSpawn[] = [];
  readonly lanes: Lane[] = [];
  readonly cars: CarSpawn[] = [];
  readonly peds: PedSpawn[] = [];
  readonly ground: THREE.BufferGeometry;
  readonly spawn: { readonly x: number; readonly z: number };
  readonly rand: Random;

  private readonly g = new GeoBuilder();
  /** 当前街区里已经被楼占住的矩形，放小物件时要避开 */
  private occupied: Rect[] = [];

  constructor(seed: number) {
    this.rand = rng(seed);
    for (let row = 0; row < GRID; row++) {
      for (let col = 0; col < GRID; col++) {
        const x0 = blockStart(col);
        const z0 = blockStart(row);
        const type = TYPE_BY_LETTER[LAYOUT[row][col]];
        this.blocks.push({ row, col, x0, z0, cx: x0 + BLOCK / 2, cz: z0 + BLOCK / 2, type });
      }
    }
    const plaza = this.blocks.find((block) => block.type === 'plaza');
    if (!plaza) throw new Error('布局里没有出生广场');
    this.spawn = { x: plaza.cx, z: plaza.cz + 8.4 };

    this.buildRoads();
    this.buildBeach();
    for (const block of this.blocks) this.buildBlock(block);
    this.buildStreetFurniture();
    this.ground = this.g.build();
  }

  // ------------------------------------------------------------ 小工具

  private tint(kind: string): number {
    const count = tintCount(kind);
    return count > 0 ? Math.floor(this.rand() * count) : -1;
  }

  private prop(kind: string, x: number, z: number, rot = 0, scale = 1): void {
    this.props.push({ kind, x, z, rot, tint: this.tint(kind), scale });
  }

  private free(x: number, z: number, radius: number): boolean {
    return this.occupied.every((rect) => x < rect.x0 - radius || x > rect.x1 + radius || z < rect.z0 - radius || z > rect.z1 + radius);
  }

  private building(x: number, z: number, w: number, d: number, h: number, style: BuildingStyle, category: BuildingCategory, wall: string, roof: string, pieces: readonly RoofPiece[] = []): void {
    this.buildings.push({ x, z, w, d, h, style, category, wall, roof, seed: this.rand(), pieces });
    this.occupied.push({ x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2 });
  }

  /** 街区里的地面：四周 2 米人行道 + 中间 30×30 的本底，整块垫高并带路缘 */
  private pad(block: Block, color: THREE.Color, surface: number): void {
    const { g } = this;
    const { x0, z0 } = block;
    const x1 = x0 + BLOCK;
    const z1 = z0 + BLOCK;
    g.slab(x0 - 2, z0 - 2, x1 + 2, z1 + 2, 0, CURB, null, 0, PAL.curb, SURFACE.curb);
    g.quad(x0 - 2, z0 - 2, x1 + 2, z0, CURB, PAL.pavement, SURFACE.pavement);
    g.quad(x0 - 2, z1, x1 + 2, z1 + 2, CURB, PAL.pavement, SURFACE.pavement);
    g.quad(x0 - 2, z0, x0, z1, CURB, PAL.pavement, SURFACE.pavement);
    g.quad(x1, z0, x1 + 2, z1, CURB, PAL.pavement, SURFACE.pavement);
    g.quad(x0, z0, x1, z1, CURB, color, surface);
  }

  private freePeds(block: Block, count: number, minX = block.x0 + 1, minZ = block.z0 + 1, maxX = block.x0 + BLOCK - 1, maxZ = block.z0 + BLOCK - 1): void {
    for (let i = 0; i < count; i++) {
      this.peds.push({
        x: range(this.rand, minX, maxX),
        z: range(this.rand, minZ, maxZ),
        mode: 'free',
        axis: chance(this.rand, 0.5) ? 'x' : 'z',
        dir: chance(this.rand, 0.5) ? 1 : -1,
        minX,
        minZ,
        maxX,
        maxZ,
        tint: this.tint('person'),
        speed: range(this.rand, 1.1, 1.6),
      });
    }
  }

  // ------------------------------------------------------------ 道路和沙滩

  private buildRoads(): void {
    const { g } = this;
    const edge = CORE - 2;
    const centers: number[] = [];
    for (let k = 0; k <= GRID; k++) centers.push(roadCenter(k));

    for (const c of centers) {
      g.quad(c - ROAD_HALF, -edge, c + ROAD_HALF, edge, 0, PAL.asphalt, SURFACE.asphalt);
    }
    for (const h of centers) {
      for (let j = 0; j < GRID; j++) {
        g.quad(centers[j] + ROAD_HALF, h - ROAD_HALF, centers[j + 1] - ROAD_HALF, h + ROAD_HALF, 0, PAL.asphalt, SURFACE.asphalt);
      }
    }

    // 外圈人行道
    g.slab(-CORE, -CORE, CORE, -edge, 0, CURB, PAL.pavement, SURFACE.pavement, PAL.curb, SURFACE.curb);
    g.slab(-CORE, edge, CORE, CORE, 0, CURB, PAL.pavement, SURFACE.pavement, PAL.curb, SURFACE.curb);
    g.slab(-CORE, -edge, -edge, edge, 0, CURB, PAL.pavement, SURFACE.pavement, PAL.curb, SURFACE.curb);
    g.slab(edge, -edge, CORE, edge, 0, CURB, PAL.pavement, SURFACE.pavement, PAL.curb, SURFACE.curb);

    // 中间的虚线，路口里不画
    const y = 0.012;
    const nearCross = (value: number) => centers.some((center) => Math.abs(value - center) < 9);
    for (const c of centers) {
      for (let z = -edge + 4; z + 3 < edge; z += 6) {
        if (!nearCross(z + 1.5)) g.quad(c - 0.08, z, c + 0.08, z + 3, y, PAL.paint, SURFACE.paint);
      }
    }
    for (const h of centers) {
      for (let x = -edge + 4; x + 3 < edge; x += 6) {
        if (!nearCross(x + 1.5)) g.quad(x, h - 0.08, x + 3, h + 0.08, y, PAL.paint, SURFACE.paint);
      }
    }

    // 每个路口四个方向的斑马线和井盖
    for (const v of centers) {
      for (const h of centers) {
        const far = ROAD_HALF + 3.2;
        const near = ROAD_HALF + 0.6;
        for (let i = 0; i < 7; i++) {
          const offset = -3.5 + i;
          g.quad(v + offset, h - far, v + offset + 0.5, h - near, y, PAL.paint, SURFACE.paint);
          g.quad(v + offset, h + near, v + offset + 0.5, h + far, y, PAL.paint, SURFACE.paint);
          g.quad(v - far, h + offset, v - near, h + offset + 0.5, y, PAL.paint, SURFACE.paint);
          g.quad(v + near, h + offset, v + far, h + offset + 0.5, y, PAL.paint, SURFACE.paint);
        }
      }
    }
    for (let i = 0; i < 90; i++) {
      const along = range(this.rand, -edge + 6, edge - 6);
      const c = pick(this.rand, centers);
      const side = chance(this.rand, 0.5) ? LANE_OFFSET : -LANE_OFFSET;
      if (chance(this.rand, 0.5)) this.g.disc(c + side, along, 0.55, y + 0.012, PAL.manhole, SURFACE.asphalt, 12);
      else this.g.disc(along, c + side, 0.55, y + 0.012, PAL.manhole, SURFACE.asphalt, 12);
    }

    // 车道：靠右行驶
    for (const c of centers) {
      this.lanes.push({ axis: 'z', fixed: c + LANE_OFFSET, dir: -1 });
      this.lanes.push({ axis: 'z', fixed: c - LANE_OFFSET, dir: 1 });
    }
    for (const h of centers) {
      this.lanes.push({ axis: 'x', fixed: h - LANE_OFFSET, dir: -1 });
      this.lanes.push({ axis: 'x', fixed: h + LANE_OFFSET, dir: 1 });
    }
  }

  private buildBeach(): void {
    const { g } = this;
    const y = 0.04;
    g.polygon(
      [
        [-CORE, -SHORE],
        [CORE, -SHORE],
        [SHORE, -CORE],
        [-SHORE, -CORE],
      ],
      y,
      PAL.sand,
      SURFACE.sand,
    );
    g.polygon(
      [
        [-CORE, SHORE],
        [CORE, SHORE],
        [SHORE, CORE],
        [-SHORE, CORE],
      ],
      y,
      PAL.sand,
      SURFACE.sand,
    );
    g.quad(-SHORE, -CORE, -CORE, CORE, y, PAL.sand, SURFACE.sand);
    g.quad(CORE, -CORE, SHORE, CORE, y, PAL.sand, SURFACE.sand);

    // 滨海步道：一圈木栈道，再摆棕榈、长椅、路灯、遮阳伞、小船
    const inner = CORE + 2.5;
    const outer = inner + 3.5;
    const w = PAL.wood;
    const s = SURFACE.wood;
    g.quad(-inner, -outer, inner, -inner, y + 0.02, w, s);
    g.quad(-inner, inner, inner, outer, y + 0.02, w, s);
    g.quad(-outer, -inner, -inner, inner, y + 0.02, w, s);
    g.quad(inner, -inner, outer, inner, y + 0.02, w, s);

    // 每条边：起点、终点、朝海的方向
    const sides: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
      [-inner, -inner, inner, -inner, 0, -1],
      [-inner, inner, inner, inner, 0, 1],
      [-inner, -inner, -inner, inner, -1, 0],
      [inner, -inner, inner, inner, 1, 0],
    ];
    for (const [ax, az, bx, bz, nx, nz] of sides) {
      const horizontal = az === bz;
      const steps = Math.max(1, Math.floor(Math.hypot(bx - ax, bz - az) / 9));
      // 长椅朝着海，路灯的头朝着步道
      const yaw = horizontal ? (nz < 0 ? Math.PI : 0) : nx < 0 ? -Math.PI / 2 : Math.PI / 2;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        if (i % 2 === 0) this.prop('palm', x + nx * 6.5, z + nz * 6.5, range(this.rand, -0.3, 0.3), range(this.rand, 0.85, 1.15));
        else this.prop(horizontal ? 'bench' : 'lamp', x, z, yaw);
        if (chance(this.rand, 0.5)) {
          const out = range(this.rand, 4, 12);
          const along = range(this.rand, -4, 4);
          this.prop('umbrella', x + nx * out + (horizontal ? along : 0), z + nz * out + (horizontal ? 0 : along), range(this.rand, 0, Math.PI));
        }
      }
    }
    for (let i = 0; i < 10; i++) {
      const side = Math.floor(this.rand() * 4);
      const along = range(this.rand, -150, 150);
      const out = range(this.rand, 188, 196);
      const [x, z] = side === 0 ? [along, -out] : side === 1 ? [along, out] : side === 2 ? [-out, along] : [out, along];
      this.prop(chance(this.rand, 0.5) ? 'boat' : 'umbrella', x, z, range(this.rand, 0, Math.PI * 2));
    }
    for (let i = 0; i < 40; i++) {
      const side = Math.floor(this.rand() * 4);
      const along = range(this.rand, -165, 165);
      const out = range(this.rand, 180, 194);
      const [x, z] = side === 0 ? [along, -out] : side === 1 ? [along, out] : side === 2 ? [-out, along] : [out, along];
      if (isLand(x, z)) {
        this.peds.push({ x, z, mode: 'free', axis: 'x', dir: 1, minX: x - 6, minZ: z - 6, maxX: x + 6, maxZ: z + 6, tint: this.tint('person'), speed: range(this.rand, 1.0, 1.4) });
      }
    }
  }

  // ------------------------------------------------------------ 街区

  private buildBlock(block: Block): void {
    this.occupied = [];
    switch (block.type) {
      case 'plaza':
        this.plaza(block);
        break;
      case 'downtown':
        this.downtown(block);
        break;
      case 'tower':
        this.tower(block);
        break;
      case 'oldtown':
        this.oldtown(block);
        break;
      case 'residential':
        this.residential(block);
        break;
      case 'park':
        this.park(block);
        break;
      case 'beach':
        this.beach(block);
        break;
      case 'market':
        this.market(block);
        break;
      case 'lot':
        this.lot(block);
        break;
    }
  }

  /** 朝目标转多少弧度，让模型的正面（+Z）对着它 */
  private face(x: number, z: number, targetX: number, targetZ: number): number {
    return Math.atan2(targetX - x, targetZ - z);
  }

  /** 沿着街区的四条边摆小物件（放在人行道内侧），避开楼 */
  private edgeProps(block: Block, kinds: readonly string[], spacing: number): void {
    const { x0, z0 } = block;
    const inset = 1.2;
    for (let t = spacing / 2; t < BLOCK; t += spacing) {
      const spots: ReadonlyArray<readonly [number, number, number]> = [
        [x0 + t, z0 + inset, 0],
        [x0 + t, z0 + BLOCK - inset, Math.PI],
        [x0 + inset, z0 + t, Math.PI / 2],
        [x0 + BLOCK - inset, z0 + t, -Math.PI / 2],
      ];
      for (const [x, z, rot] of spots) {
        const kind = pick(this.rand, kinds);
        if (chance(this.rand, 0.45) && this.free(x, z, 1)) this.prop(kind, x, z, rot + range(this.rand, -0.2, 0.2));
      }
    }
  }

  private plaza(block: Block): void {
    const { g } = this;
    const { cx, cz, x0, z0 } = block;
    this.pad(block, PAL.stone, SURFACE.stone);
    g.disc(cx, cz, 9.6, ON_PAD, PAL.stoneWarm, SURFACE.stone, 48);
    g.disc(cx, cz, 5.8, ON_LAWN, PAL.stone, SURFACE.stone, 40);

    this.prop('fountain', cx, cz);
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + 0.3;
      const x = cx + Math.cos(angle) * 7.6;
      const z = cz + Math.sin(angle) * 7.6;
      if (Math.abs(z - this.spawn.z) < 1.8 && Math.abs(x - this.spawn.x) < 2) continue;
      this.prop('bench', x, z, this.face(x, z, cx, cz));
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = cx + sx * 11.6;
        const z = cz + sz * 11.6;
        g.disc(x, z, 3.4, ON_PAD, PAL.lawn, SURFACE.lawn, 24);
        this.prop('tree_small', x, z, range(this.rand, 0, Math.PI));
      }
      this.prop('kiosk', cx + sx * 11.4, cz + sx * 4.2, this.face(cx + sx * 11.4, cz + sx * 4.2, cx, cz));
      this.prop('lamp', cx + sx * 4.4, cz - 10.4);
      this.prop('lamp', cx + sx * 4.4, cz + 10.4);
      this.prop('planter', cx + sx * 4.6, cz + sx * 0.8);
      this.prop('bin', cx + sx * 14.2, cz + 8.6 * sx);
    }
    this.prop('hydrant', x0 + 1.4, z0 + 1.4);
    this.prop('cone', cx - 3.2, cz + 3.4);
    this.prop('cone', cx + 2.6, cz - 2.2);
    this.prop('bollard', x0 + 15, z0 + 1.3);
    this.prop('bollard', x0 + 13.6, z0 + 1.3);
    this.prop('bollard', x0 + 16.4, z0 + 1.3);
    this.prop('mailbox', x0 + 1.3, z0 + 16);
    this.freePeds(block, 44, x0 + 1.5, z0 + 1.5, x0 + 28.5, z0 + 28.5);
  }

  private downtown(block: Block): void {
    const { g } = this;
    const { x0, z0 } = block;
    this.pad(block, PAL.pavement, SURFACE.pavement);
    const cells: Array<[number, number]> = [
      [2, 2],
      [15, 2],
      [2, 15],
      [15, 15],
    ];
    const garden = Math.floor(this.rand() * 4);
    cells.forEach(([ox, oz], index) => {
      const midX = x0 + ox + 6.5;
      const midZ = z0 + oz + 6.5;
      if (index === garden) {
        g.quad(x0 + ox, z0 + oz, x0 + ox + 13, z0 + oz + 13, ON_PAD, PAL.lawn, SURFACE.lawn);
        g.quad(midX - 0.9, z0 + oz, midX + 0.9, z0 + oz + 13, ON_LAWN, PAL.path, SURFACE.stone);
        g.quad(x0 + ox, midZ - 0.9, x0 + ox + 13, midZ + 0.9, ON_LAWN, PAL.path, SURFACE.stone);
        for (const [dx, dz] of [
          [-3.6, -3.6],
          [3.6, -3.6],
          [-3.6, 3.6],
          [3.6, 3.6],
        ]) {
          this.prop(chance(this.rand, 0.5) ? 'tree' : 'tree_small', midX + dx, midZ + dz, range(this.rand, 0, Math.PI));
        }
        this.prop('bench', midX - 2.4, midZ, Math.PI / 2);
        this.prop('bench', midX + 2.4, midZ, -Math.PI / 2);
        this.prop('lamp', midX, midZ - 3);
        return;
      }
      const roll = this.rand();
      const category: BuildingCategory = roll < 0.3 ? 'mid' : roll < 0.82 ? 'tower' : 'skyscraper';
      const w = category === 'skyscraper' ? 13 : range(this.rand, 10.5, 12.5);
      const d = category === 'skyscraper' ? 13 : range(this.rand, 10.5, 12.5);
      const h = category === 'mid' ? range(this.rand, 22, 34) : category === 'tower' ? range(this.rand, 38, 62) : range(this.rand, 70, 96);
      const glass = category === 'mid' ? chance(this.rand, 0.35) : chance(this.rand, 0.8);
      const pieces: RoofPiece[] = [];
      const roof = pick(this.rand, ROOFS);
      pieces.push(makePiece('box', w * 0.22, h, -d * 0.2, 3.2, 2.6, 2.4, '#d7d2c6'));
      pieces.push(makePiece('box', -w * 0.24, h, d * 0.18, 1.6, 1.2, 1.6, '#9aa0a6'));
      if (category === 'skyscraper') {
        pieces.push(makePiece('cylinder', 0, h, 0, 7.4, 0.3, 7.4, '#3d444d'));
        pieces.push(makePiece('box', w * 0.36, h, d * 0.34, 0.5, 12, 0.5, '#aab0b8'));
      } else if (chance(this.rand, 0.5)) {
        pieces.push(makePiece('cylinder', -w * 0.25, h, -d * 0.25, 2.2, 2.6, 2.2, '#8a8f96'));
      }
      this.building(midX, midZ, w, d, h, glass ? 1 : 0, category, glass ? pick(this.rand, GLASS_WALLS) : pick(this.rand, WALLS), roof, pieces);
    });
    this.edgeProps(block, ['planter', 'tree_small', 'lamp', 'bin', 'bench'], 6);
    this.freePeds(block, 10);
  }

  private tower(block: Block): void {
    const { g } = this;
    const { cx, cz } = block;
    this.pad(block, PAL.pavement, SURFACE.pavement);
    g.quad(block.x0 + 3, block.z0 + 3, block.x0 + 27, block.z0 + 27, ON_PAD, PAL.stone, SURFACE.stone);
    g.quad(block.x0, block.z0, cx - 3, block.z0 + 30, ON_LAWN, PAL.lawn, SURFACE.lawn);
    g.quad(cx + 3, block.z0, block.x0 + 30, block.z0 + 30, ON_LAWN, PAL.lawn, SURFACE.lawn);
    g.quad(cx - 3, block.z0, cx + 3, block.z0 + 30, ON_TOP, PAL.path, SURFACE.stone);
    const h = range(this.rand, 64, 94);
    const pieces: RoofPiece[] = [
      makePiece('box', 0, 0, 0, 24, 16, 24, '#d9d2c4'),
      makePiece('box', 5, 16, 4, 3, 2.4, 3, '#9aa0a6'),
      makePiece('box', -6, 16, -5, 2.2, 3.2, 2.2, '#aab0b8'),
      makePiece('cylinder', 0, h, 0, 8, 0.3, 8, '#3d444d'),
      makePiece('box', 4.2, h, -4.2, 0.35, 11, 0.35, '#aab0b8'),
    ];
    this.building(cx, cz, 15, 15, h, 1, 'skyscraper', pick(this.rand, GLASS_WALLS), '#4a5160', pieces);
    this.occupied.push({ x0: cx - 12, z0: cz - 12, x1: cx + 12, z1: cz + 12 });
    for (const [dx, dz] of [
      [-10.5, -10.5],
      [10.5, -10.5],
      [-10.5, 10.5],
      [10.5, 10.5],
    ]) {
      this.prop('planter', cx + dx, cz + dz);
      this.prop('lamp', cx + dx * 0.72, cz + dz * 0.72);
    }
    this.prop('bench', cx - 10.6, cz, Math.PI / 2);
    this.prop('bench', cx + 10.6, cz, -Math.PI / 2);
    this.prop('bin', cx + 10.6, cz + 3);
    this.edgeProps(block, ['tree_small', 'bush', 'planter'], 7.5);
    this.freePeds(block, 6);
  }

  private oldtown(block: Block): void {
    const { g } = this;
    const { x0, z0, cx, cz } = block;
    this.pad(block, PAL.pavement, SURFACE.pavement);
    const depth = 9;
    const row = (horizontal: boolean, from: number, to: number, fixed: number, facing: number) => {
      let cursor = from;
      while (cursor < to - 0.01) {
        const width = Math.min(to - cursor, range(this.rand, 5.5, 8.5));
        const floors = 3 + Math.floor(this.rand() * 3);
        const h = floors * 3.1 + 0.7;
        const wall = pick(this.rand, WALLS);
        const roof = pick(this.rand, ROOFS);
        const pieces: RoofPiece[] = [];
        const length = width - 0.15;
        if (chance(this.rand, 0.6)) pieces.push(pitchedRoof(horizontal ? length : depth, horizontal ? depth : length, h, range(this.rand, 1.8, 2.8), roof));
        else {
          pieces.push(makePiece('box', 0, h, 0, (horizontal ? length : depth) - 1.2, 1.4, (horizontal ? depth : length) - 1.2, '#d7d2c6'));
          pieces.push(makePiece('box', 0.8, h, -0.6, 1.2, 0.9, 1.2, '#9aa0a6'));
        }
        const mid = cursor + width / 2;
        const awningColor = pick(this.rand, AWNINGS);
        if (chance(this.rand, 0.6)) {
          // 一层的雨篷，朝街那一边探出去
          if (horizontal) {
            pieces.push(makePiece('box', 0, 2.7, facing * (depth / 2 + 0.5), Math.min(width - 1.6, 5), 0.08, 1.1, awningColor, facing * 0.38, 0, 0));
          } else {
            pieces.push(makePiece('box', facing * (depth / 2 + 0.5), 2.7, 0, 1.1, 0.08, Math.min(width - 1.6, 5), awningColor, 0, 0, -facing * 0.38));
          }
        }
        if (horizontal) this.building(mid, fixed, length, depth, h, 0, 'low', wall, roof, pieces);
        else this.building(fixed, mid, depth, length, h, 0, 'low', wall, roof, pieces);
        cursor += width;
      }
    };
    row(true, x0, x0 + BLOCK, z0 + depth / 2, -1);
    row(true, x0, x0 + BLOCK, z0 + BLOCK - depth / 2, 1);
    row(false, z0 + depth, z0 + BLOCK - depth, x0 + depth / 2, -1);
    row(false, z0 + depth, z0 + BLOCK - depth, x0 + BLOCK - depth / 2, 1);

    // 院子
    const a = x0 + depth;
    const b = z0 + depth;
    g.quad(a, b, a + BLOCK - depth * 2, b + BLOCK - depth * 2, ON_PAD, PAL.lawn, SURFACE.lawn);
    g.quad(a, cz - 1, a + BLOCK - depth * 2, cz + 1, ON_LAWN, PAL.path, SURFACE.stone);
    g.quad(cx - 1, b, cx + 1, b + BLOCK - depth * 2, ON_LAWN, PAL.path, SURFACE.stone);
    g.disc(cx, cz, 2.2, ON_TOP, PAL.water, SURFACE.water, 20);
    for (const [dx, dz] of [
      [-3.6, -3.6],
      [3.6, -3.6],
      [-3.6, 3.6],
      [3.6, 3.6],
    ]) {
      if (chance(this.rand, 0.75)) this.prop(chance(this.rand, 0.4) ? 'tree' : 'tree_small', cx + dx, cz + dz, range(this.rand, 0, Math.PI));
    }
    this.prop('bench', cx - 3, cz + 1.6, Math.PI);
    this.prop('bench', cx + 3, cz - 1.6, 0);
    this.prop('lamp', cx + 1.6, cz + 1.6);
    this.prop('bin', a + 0.6, b + 0.6);
    this.freePeds(block, 7, a, b, a + BLOCK - depth * 2, b + BLOCK - depth * 2);
  }

  private residential(block: Block): void {
    const { g } = this;
    const { x0, z0 } = block;
    this.pad(block, PAL.lawn, SURFACE.lawn);
    for (const ox of [0, 15]) {
      for (const oz of [0, 15]) {
        const north = oz === 0;
        const w = range(this.rand, 7.6, 9.2);
        const d = range(this.rand, 6.6, 8);
        const h = 4.4;
        const hx = x0 + ox + 7.5 + range(this.rand, -0.8, 0.8);
        const hz = north ? z0 + oz + 3.2 + d / 2 : z0 + oz + 15 - 3.2 - d / 2;
        const front = north ? hz + d / 2 : hz - d / 2;
        const fenceZ = north ? z0 + oz + 14.4 : z0 + oz + 0.6;
        const pieces: RoofPiece[] = [pitchedRoof(w, d, h, range(this.rand, 2.2, 3), pick(this.rand, ROOFS))];
        pieces.push(makePiece('box', 0, h + 1.4, -0.6, 0.7, 1.4, 0.7, '#b9b2a6'));
        this.building(hx, hz, w, d, h, 0, 'hut', pick(this.rand, WALLS), pick(this.rand, ROOFS), pieces);

        // 院子：栅栏、门前小路、灌木
        const fenceColor = chance(this.rand, 0.5) ? '#f4f1e8' : WOOD_FENCE;
        const yardX0 = x0 + ox + 0.6;
        const yardX1 = x0 + ox + 14.4;
        const gate = hx + range(this.rand, -1, 1);
        this.fence(fenceColor, yardX0, fenceZ, gate - 0.7, fenceZ);
        this.fence(fenceColor, gate + 0.7, fenceZ, yardX1, fenceZ);
        const pathFrom = north ? fenceZ : front;
        const pathTo = north ? front : fenceZ;
        g.quad(gate - 0.6, Math.min(pathFrom, pathTo), gate + 0.6, Math.max(pathFrom, pathTo), ON_PAD, PAL.path, SURFACE.stone);
        for (let i = 0; i < 4; i++) {
          this.prop('bush', hx - w / 2 + 0.9 + i * (w - 1.8) / 3, front + (north ? 0.75 : -0.75));
        }
        this.prop('mailbox', gate, fenceZ + (north ? -0.9 : 0.9), north ? Math.PI : 0);
        const yardSide = chance(this.rand, 0.5) ? -1 : 1;
        if (chance(this.rand, 0.5)) {
          const px = hx + yardSide * (w / 2 + 2.4);
          const pz = hz + range(this.rand, -1, 1);
          g.slab(px - 2.4, pz - 1.5, px + 2.4, pz + 1.5, CURB, CURB + 0.08, POOL, SURFACE.water, PAL.curb, SURFACE.curb);
          g.quad(px - 2.1, pz - 1.2, px + 2.1, pz + 1.2, CURB + 0.085, new THREE.Color('#7fd8ee'), SURFACE.water);
        } else {
          const px = hx - yardSide * (w / 2 + 2.2);
          const pz = north ? z0 + oz + 10.5 : z0 + oz + 4.5;
          g.quad(px - 1.6, pz - 3.2, px + 1.6, pz + 3.2, ON_PAD, PAL.pavement, SURFACE.pavement);
          this.prop(pick(this.rand, ['car', 'car', 'pickup', 'van']), px, pz, chance(this.rand, 0.5) ? 0 : Math.PI);
        }
        if (chance(this.rand, 0.85)) {
          this.prop(chance(this.rand, 0.35) ? 'tree' : 'tree_small', hx + yardSide * (w / 2 + 1.6) * (chance(this.rand, 0.5) ? 1 : -1), hz + range(this.rand, -5, 5), range(this.rand, 0, Math.PI));
        }
      }
    }
    this.edgeProps(block, ['tree_small', 'bush', 'hydrant'], 10);
    this.freePeds(block, 4);
  }

  /** 一段栅栏：横板 + 立柱 */
  private fence(color: string, x0: number, z0: number, x1: number, z1: number): void {
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (length < 0.3) return;
    const horizontal = Math.abs(z1 - z0) < 0.01;
    const pieces: RoofPiece[] = [
      makePiece('box', (x0 + x1) / 2, 0.75, (z0 + z1) / 2, horizontal ? length : 0.07, 0.08, horizontal ? 0.07 : length, color),
      makePiece('box', (x0 + x1) / 2, 0.35, (z0 + z1) / 2, horizontal ? length : 0.07, 0.08, horizontal ? 0.07 : length, color),
    ];
    // 栅栏不属于任何一栋楼，但走的也是「附加件」这条路：挂在离它最近的那栋楼上
    const owner = this.buildings[this.buildings.length - 1];
    if (owner) {
      for (const piece of pieces) {
        this.attach(owner, piece);
      }
    }
  }

  /** 把一个世界坐标的附加件改挂到某栋楼上（换成相对楼底中心的坐标） */
  private attach(owner: BuildingSpawn, piece: RoofPiece): void {
    const local = { ...piece, x: piece.x - owner.x, z: piece.z - owner.z };
    const mutable = owner as unknown as { pieces: RoofPiece[] };
    mutable.pieces.push(local);
  }

  private park(block: Block): void {
    const { g } = this;
    const { x0, z0, cx, cz } = block;
    this.pad(block, PAL.lawn, SURFACE.lawn);
    g.quad(cx - 1.3, z0, cx + 1.3, z0 + BLOCK, ON_PAD, PAL.path, SURFACE.stone);
    g.quad(x0, cz - 1.3, x0 + BLOCK, cz + 1.3, ON_PAD, PAL.path, SURFACE.stone);
    const ring: Array<[number, number]> = [];
    for (let i = 0; i <= 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      ring.push([cx + Math.cos(angle) * 8, cz + Math.sin(angle) * 8]);
    }
    g.strip(ring, 2.2, ON_LAWN, PAL.path, SURFACE.stone);
    if (chance(this.rand, 0.5)) {
      g.disc(cx, cz, 4.2, ON_LAWN, PAL.water, SURFACE.water, 32, 1.25, 0.85);
      g.disc(cx, cz, 4.2, ON_TOP, new THREE.Color('#8fe0ea'), SURFACE.water, 32, 1.2, 0.8);
    } else {
      this.prop('fountain', cx, cz);
    }
    let placed = 0;
    for (let tries = 0; tries < 140 && placed < 24; tries++) {
      const x = range(this.rand, x0 + 2, x0 + BLOCK - 2);
      const z = range(this.rand, z0 + 2, z0 + BLOCK - 2);
      const dx = Math.abs(x - cx);
      const dz = Math.abs(z - cz);
      const onPath = dx < 2.6 || dz < 2.6 || Math.abs(Math.hypot(dx, dz) - 8) < 2.2;
      const inMiddle = Math.hypot(dx, dz) < 5.4;
      if (onPath || inMiddle) continue;
      this.prop(chance(this.rand, 0.55) ? 'tree' : 'tree_small', x, z, range(this.rand, 0, Math.PI), range(this.rand, 0.85, 1.15));
      placed++;
    }
    for (let i = 0; i < 10; i++) {
      const x = range(this.rand, x0 + 1.5, x0 + BLOCK - 1.5);
      const z = range(this.rand, z0 + 1.5, z0 + BLOCK - 1.5);
      if (this.free(x, z, 0.8)) this.prop('bush', x, z);
    }
    for (const [x, z, rot] of [
      [cx + 2.2, z0 + 7, -Math.PI / 2],
      [cx - 2.2, z0 + 23, Math.PI / 2],
      [x0 + 7, cz + 2.2, Math.PI],
      [x0 + 23, cz - 2.2, 0],
      [cx + 5.6, cz + 5.6, -3 * Math.PI / 4],
      [cx - 5.6, cz - 5.6, Math.PI / 4],
    ] as const) {
      this.prop('bench', x, z, rot);
    }
    this.prop('lamp', x0 + 2, z0 + 2);
    this.prop('lamp', x0 + 28, z0 + 28);
    this.prop('bin', cx + 2.4, z0 + 14.6);
    this.prop('bin', cx - 2.4, z0 + 15.4);
    this.freePeds(block, 11);
  }

  private beach(block: Block): void {
    const { g } = this;
    const { x0, z0, cx, cz } = block;
    this.pad(block, PAL.sand, SURFACE.sand);
    for (let i = 0; i < 9; i++) {
      const x = range(this.rand, x0 + 2.5, x0 + BLOCK - 2.5);
      const z = range(this.rand, z0 + 2.5, z0 + BLOCK - 2.5);
      this.prop('umbrella', x, z, range(this.rand, 0, Math.PI * 2));
      const towel = pick(this.rand, TOWELS);
      const along = chance(this.rand, 0.5);
      g.quad(x - (along ? 1.1 : 0.45), z + 1.5 - (along ? 0.45 : 1.1), x + (along ? 1.1 : 0.45), z + 1.5 + (along ? 0.45 : 1.1), ON_PAD, new THREE.Color(towel), SURFACE.paint);
    }
    for (let i = 0; i < 11; i++) {
      const x = range(this.rand, x0 + 2, x0 + BLOCK - 2);
      const z = range(this.rand, z0 + 2, z0 + BLOCK - 2);
      if (this.free(x, z, 1.2)) this.prop('palm', x, z, range(this.rand, 0, Math.PI), range(this.rand, 0.8, 1.2));
    }
    for (const [dx, dz] of [
      [-11, -11],
      [11, 11],
    ]) {
      const pieces: RoofPiece[] = [pitchedRoof(4.4, 4.4, 3, 1.3, pick(this.rand, ['#2fb3a3', '#e6453c', '#f2b531']))];
      this.building(cx + dx, cz + dz, 4.2, 4.2, 3, 0, 'hut', '#faf6ee', '#2f7f78', pieces);
    }
    // 救生塔：一栋红色的小楼，顶上一个白亭子
    const towerPieces: RoofPiece[] = [
      makePiece('box', 0, 2.2, 0, 3.6, 0.25, 3.6, '#f4f1e8'),
      makePiece('box', 0, 2.45, 0, 2.4, 1.7, 2.4, '#f4f1e8'),
      makePiece('box', 0, 4.15, 0, 3.2, 0.2, 3.2, '#e6453c'),
    ];
    this.building(cx + 11, cz - 11, 2.6, 2.6, 2.2, 0, 'hut', '#ef8f7a', '#f2b531', towerPieces);
    this.prop('boat', cx - 11, cz + 11, 0.7);
    this.prop('boat', cx - 9.4, cz + 12.4, 0.2);
    this.prop('bin', cx, cz);
    this.freePeds(block, 15);
  }

  private market(block: Block): void {
    const { g } = this;
    const { x0, z0, cx, cz } = block;
    this.pad(block, PAL.stone, SURFACE.stone);
    g.quad(x0 + 1, cz - 3, x0 + BLOCK - 1, cz + 3, ON_PAD, PAL.stoneWarm, SURFACE.stone);
    for (const side of [-1, 1]) {
      for (const dx of [-9.5, 0, 9.5]) {
        const x = cx + dx;
        const z = cz + side * 6.4;
        this.prop('kiosk', x, z, this.face(x, z, x, cz) + range(this.rand, -0.12, 0.12));
        this.prop('bin', x + 2.2, z + side * 1.2);
      }
    }
    for (const dx of [-13.4, 13.4]) {
      for (const dz of [-13.4, 13.4]) {
        this.prop('planter', cx + dx, cz + dz);
        this.prop('lamp', cx + dx * 0.82, cz + dz * 0.82);
      }
    }
    for (const [x, z, rot] of [
      [cx - 5, cz, Math.PI],
      [cx + 5, cz, 0],
      [cx, cz - 1.9, Math.PI / 2],
      [cx, cz + 1.9, -Math.PI / 2],
      [x0 + 15, z0 + 1.6, Math.PI],
      [x0 + 15, z0 + 28.4, 0],
    ] as const) {
      this.prop('bench', x, z, rot);
    }
    this.prop('cone', x0 + 2, z0 + 2);
    this.prop('cone', x0 + 3, z0 + 2.6);
    this.freePeds(block, 27);
  }

  private lot(block: Block): void {
    const { g } = this;
    const { x0, z0, cx, cz } = block;
    this.pad(block, PAL.asphalt, SURFACE.asphalt);
    const kinds = ['car', 'car', 'car', 'pickup', 'van'];
    for (const z of [z0 + 6, z0 + 15, z0 + 24]) {
      for (let i = 0; i <= 9; i++) {
        const x = x0 + 2.5 + i * 2.8;
        if (i < 9) {
          g.quad(x, z - 5.2, x + 0.12, z + 5.2, ON_PAD, PAL.paint, SURFACE.paint);
        }
        if (i === 9) break;
        if (chance(this.rand, 0.74)) this.prop(pick(this.rand, kinds), x + 1.4, z - 2.6, Math.PI + range(this.rand, -0.05, 0.05));
        if (chance(this.rand, 0.74)) this.prop(pick(this.rand, kinds), x + 1.4, z + 2.6, range(this.rand, -0.05, 0.05));
      }
    }
    const pieces: RoofPiece[] = [makePiece('box', 0, 2.8, 0, 4, 0.3, 4, '#4a5160')];
    this.building(cx - 13, cz - 13, 3.2, 3.2, 2.8, 0, 'hut', '#e8b84a', '#4a5160', pieces);
    for (const [dx, dz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      this.prop('lamp', cx + dx * 13.6, cz + dz * 1.2);
    }
    this.prop('cone', cx + 12, cz - 12.5);
    this.prop('cone', cx + 12.8, cz - 12.1);
    this.freePeds(block, 4);
  }

  // ------------------------------------------------------------ 街道小件和行人

  private buildStreetFurniture(): void {
    const { blocks } = this;
    for (const block of blocks) {
      const { x0, z0 } = block;
      this.occupied = [];
      // 四条人行道：路灯、小树、消防栓、垃圾桶、长椅轮流上
      const sides: ReadonlyArray<readonly [number, number, number]> = [
        [0, -1, 0],
        [0, 1, Math.PI],
        [-1, 0, Math.PI / 2],
        [1, 0, -Math.PI / 2],
      ];
      for (const [sx, sz, rot] of sides) {
        for (let t = 4; t < BLOCK; t += 7.5) {
          const along = t + range(this.rand, -0.8, 0.8);
          const x = sx === 0 ? x0 + along : sx < 0 ? x0 - 1 : x0 + BLOCK + 1;
          const z = sz === 0 ? z0 + along : sz < 0 ? z0 - 1 : z0 + BLOCK + 1;
          if (sx === 0 && (along < 2.6 || along > BLOCK - 2.6)) continue;
          if (sz === 0 && (along < 2.6 || along > BLOCK - 2.6)) continue;
          const phase = Math.round(t / 7.5);
          const kind = phase % 2 === 0 ? 'lamp' : pick(this.rand, ['tree_small', 'tree_small', 'hydrant', 'bin', 'bench', 'bollard', 'bollard']);
          if (kind === 'lamp' || chance(this.rand, 0.8)) this.prop(kind, x, z, rot);
        }
      }
    }

    // 路口的红绿灯：对角两个角
    for (let k = 0; k <= GRID; k++) {
      for (let m = 0; m <= GRID; m++) {
        const v = roadCenter(k);
        const h = roadCenter(m);
        this.prop('traffic', v - WALK_OFFSET, h - WALK_OFFSET, Math.PI);
        this.prop('traffic', v + WALK_OFFSET, h + WALK_OFFSET, 0);
      }
    }

    // 人行道上的行人
    const centers: number[] = [];
    for (let k = 0; k <= GRID; k++) centers.push(roadCenter(k));
    for (let i = 0; i < 420; i++) {
      const vertical = chance(this.rand, 0.5);
      const line = pick(this.rand, centers) + (chance(this.rand, 0.5) ? WALK_OFFSET : -WALK_OFFSET);
      const block = pick(this.rand, blocks);
      const start = vertical ? block.z0 : block.x0;
      const at = start + range(this.rand, 0, BLOCK);
      const dir = chance(this.rand, 0.5) ? 1 : -1;
      this.peds.push({
        x: vertical ? line : at,
        z: vertical ? at : line,
        mode: 'sidewalk',
        axis: vertical ? 'z' : 'x',
        dir,
        minX: 0,
        minZ: 0,
        maxX: 0,
        maxZ: 0,
        tint: this.tint('person'),
        speed: range(this.rand, 1.1, 1.6),
      });
    }

    // 车流
    const carKinds = ['car', 'car', 'car', 'car', 'car', 'van', 'pickup', 'bus'] as const;
    this.lanes.forEach((_lane, index) => {
      for (let n = 0; n < 5; n++) {
        const s = -168 + n * 68 + range(this.rand, 0, 40);
        this.cars.push({ kind: pick(this.rand, carKinds), lane: index, s, tint: this.tint('car'), speed: range(this.rand, 4.2, 6) });
      }
    });
  }
}

const WOOD_FENCE = '#a9825b';
