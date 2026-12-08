import * as THREE from 'three';
import { bake, transform, type BakedPart, type VertexGeometry } from './util';

/**
 * 每种物件的定义：能被多大的黑洞吞、值多少分、可以染哪些颜色，以及它的几何体。
 *
 * 几何体有两种来源：models/out/ 里有对应 GLB 的用 Forma 模型，没有的用下面代码搭的占位形状。
 * 两种都烘成同一套顶点格式（见 util.ts 的 bake），游戏里一视同仁。
 */

export interface ModelDef {
  readonly kind: string;
  /** 落地范围的外接圆半径（米）：黑洞半径 × 0.8 不小于它才能吞 */
  readonly size: number;
  /** 吞掉得多少分 */
  readonly points: number;
  /** 实例颜色的候选色（车漆、衣服、伞面）。空数组表示不染色 */
  readonly tints: readonly string[];
  /** 大概多高，名牌和遮罩用 */
  readonly height: number;
  /** 车头到车尾多长（只有车用），跟车时按它算间距 */
  readonly length?: number;
}

export const CAR_COLORS = ['#e6453c', '#f6c033', '#3a7bd5', '#f2f2ee', '#2fb3a3', '#f08a3c', '#2b2f36', '#c85a8e'] as const;
const SHIRT_COLORS = ['#e85d4a', '#f2b531', '#3b8dd6', '#43b02a', '#ee6fa8', '#8a5cd6', '#f08a3c', '#25c2b0', '#f4f1e8', '#33404f'] as const;
const LEAF_COLORS = ['#4fa84a', '#6cc25a', '#8fd06a', '#3f9a5a'] as const;
const UMBRELLA_COLORS = ['#ff6b6b', '#ffd93d', '#4dabf7', '#ff9f43', '#8ce99a', '#f78fb3'] as const;

export const MODELS: readonly ModelDef[] = [
  { kind: 'person', size: 0.3, points: 2, tints: SHIRT_COLORS, height: 1.6 },
  { kind: 'car', size: 1.4, points: 11, tints: CAR_COLORS, height: 1.5, length: 4.5 },
  { kind: 'van', size: 1.4, points: 12, tints: CAR_COLORS, height: 2.1, length: 5 },
  { kind: 'pickup', size: 1.4, points: 12, tints: CAR_COLORS, height: 1.8, length: 5 },
  { kind: 'bus', size: 2.2, points: 28, tints: ['#f08a3c', '#2fb3a3', '#3b8dd6'], height: 3.1, length: 9.2 },
  { kind: 'tree', size: 2.2, points: 14, tints: LEAF_COLORS, height: 6.5 },
  { kind: 'tree_small', size: 1.0, points: 5, tints: LEAF_COLORS, height: 3.6 },
  { kind: 'palm', size: 1.0, points: 5, tints: ['#58b86a', '#6fcf7f', '#4da85f'], height: 7.5 },
  { kind: 'bush', size: 0.8, points: 3, tints: LEAF_COLORS, height: 1.0 },
  { kind: 'lamp', size: 0.4, points: 3, tints: [], height: 5.6 },
  { kind: 'traffic', size: 0.4, points: 3, tints: [], height: 3.8 },
  { kind: 'hydrant', size: 0.35, points: 2, tints: ['#e6453c', '#f2b531'], height: 0.7 },
  { kind: 'bench', size: 0.7, points: 2, tints: ['#b98a5b', '#8a6242', '#5f7f8f'], height: 0.9 },
  { kind: 'bin', size: 0.35, points: 2, tints: ['#3d6b4f', '#4a5160', '#2f6f8f'], height: 0.9 },
  { kind: 'mailbox', size: 0.35, points: 2, tints: ['#3a7bd5', '#e6453c'], height: 1.2 },
  { kind: 'cone', size: 0.2, points: 2, tints: ['#f08a3c'], height: 0.6 },
  { kind: 'bollard', size: 0.2, points: 2, tints: ['#9aa0a6', '#d9cdb8'], height: 0.9 },
  { kind: 'planter', size: 0.8, points: 3, tints: LEAF_COLORS, height: 1.3 },
  { kind: 'kiosk', size: 1.4, points: 20, tints: ['#e85d4a', '#2fb3a3', '#f2b531', '#8a5cd6', '#f08a3c'], height: 2.9 },
  { kind: 'shelter', size: 1.4, points: 15, tints: ['#4a5160'], height: 2.9 },
  { kind: 'fountain', size: 2.2, points: 16, tints: [], height: 1.9 },
  { kind: 'umbrella', size: 1.0, points: 5, tints: UMBRELLA_COLORS, height: 2.5 },
  { kind: 'boat', size: 1.5, points: 11, tints: ['#f2f2ee', '#3a7bd5', '#e6453c'], height: 1.6 },
];

/**
 * 用 Forma 建好的模型：物件名 → models/out/ 里的文件。没列在这里的用占位形状。
 * 文件一定要真的存在：构建时 Vite 会解析这些地址，找不到就报错。模型做完一个就加一行。
 */
const FILES: Readonly<Record<string, string>> = {
  bench: new URL('./models/out/bench.glb', import.meta.url).href,
  bin: new URL('./models/out/bin.glb', import.meta.url).href,
  boat: new URL('./models/out/boat.glb', import.meta.url).href,
  bollard: new URL('./models/out/bollard.glb', import.meta.url).href,
  bus: new URL('./models/out/bus.glb', import.meta.url).href,
  bush: new URL('./models/out/bush.glb', import.meta.url).href,
  car: new URL('./models/out/car.glb', import.meta.url).href,
  cone: new URL('./models/out/cone.glb', import.meta.url).href,
  fountain: new URL('./models/out/fountain.glb', import.meta.url).href,
  hydrant: new URL('./models/out/hydrant.glb', import.meta.url).href,
  kiosk: new URL('./models/out/kiosk.glb', import.meta.url).href,
  lamp: new URL('./models/out/lamp.glb', import.meta.url).href,
  mailbox: new URL('./models/out/mailbox.glb', import.meta.url).href,
  palm: new URL('./models/out/palm.glb', import.meta.url).href,
  person: new URL('./models/out/person.glb', import.meta.url).href,
  pickup: new URL('./models/out/pickup.glb', import.meta.url).href,
  planter: new URL('./models/out/planter.glb', import.meta.url).href,
  shelter: new URL('./models/out/shelter.glb', import.meta.url).href,
  traffic: new URL('./models/out/traffic.glb', import.meta.url).href,
  tree: new URL('./models/out/tree.glb', import.meta.url).href,
  tree_small: new URL('./models/out/tree_small.glb', import.meta.url).href,
  umbrella: new URL('./models/out/umbrella.glb', import.meta.url).href,
  van: new URL('./models/out/van.glb', import.meta.url).href,
};

/** GLB 里材质名（或部件名）以这些开头的部分跟实例颜色变：车漆、上衣、树叶、伞面、车身、雨篷 */
const TINT_PREFIXES = ['paint', 'shirt', 'leaf', 'canopy', 'body', 'roof'];

/**
 * 行人身上会动的部件（见 models/src/person.forma）：1、2 是两条腿，3、4 是两条胳膊，1 和 3 在同一侧（x < 0）。
 * 身子、头、头发是 0，跟着整个身子动。
 */
const PERSON_LIMBS: Readonly<Record<string, number>> = {
  thigh_l: 1,
  shin_l: 1,
  shoe_l: 1,
  upper_l: 3,
  fore_l: 3,
  hand_l: 3,
  thigh_r: 2,
  shin_r: 2,
  shoe_r: 2,
  upper_r: 4,
  fore_r: 4,
  hand_r: 4,
};

/**
 * 行人的四个关节在哪（米，模型的静止姿势，正面的方向是 +z）。着色器里小腿、小臂按这几个点转。
 * 改了 person.forma 里手脚的尺寸，这里要一起改。
 */
export const PERSON_JOINTS = {
  hip: [0.09, 0.69, 0],
  knee: [0.09, 0.3925, 0],
  shoulder: [0.235, 1.16, 0],
  elbow: [0.235, 0.9375, 0],
} as const;

export const MODEL_BY_KIND: ReadonlyMap<string, ModelDef> = new Map(MODELS.map((model) => [model.kind, model]));

export function tintCount(kind: string): number {
  return MODEL_BY_KIND.get(kind)?.tints.length ?? 0;
}

// ---------------------------------------------------------------- 占位形状

interface PieceOptions {
  readonly metallic?: number;
  readonly roughness?: number;
  readonly tint?: boolean;
  /** 行人的手脚：哪一截会动（见 PERSON_LIMBS） */
  readonly limb?: number;
}

class Shape {
  private readonly parts: BakedPart[] = [];

  add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, color: string, options: PieceOptions = {}): this {
    this.parts.push({
      geometry,
      matrix,
      color: new THREE.Color(color),
      metallic: options.metallic ?? 0,
      roughness: options.roughness ?? 0.75,
      tintable: options.tint ?? false,
      limb: options.limb ?? 0,
    });
    return this;
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, options: PieceOptions = {}, ry = 0): this {
    return this.add(new THREE.BoxGeometry(w, h, d), transform(x, y, z, 0, ry, 0), color, options);
  }

  /** 竖着的圆柱，底面在 y；topRadius 和 radius 不同时是圆台 */
  cylinder(radius: number, height: number, x: number, baseY: number, z: number, color: string, options: PieceOptions = {}, segments = 12, topRadius = radius): this {
    const geometry = new THREE.CylinderGeometry(topRadius, radius, height, segments);
    return this.add(geometry, transform(x, baseY + height / 2, z), color, options);
  }

  /** 横着的圆柱（车轮），轴向 x */
  wheel(radius: number, width: number, x: number, y: number, z: number, color: string): this {
    return this.add(new THREE.CylinderGeometry(radius, radius, width, 12), transform(x, y, z, 0, 0, Math.PI / 2), color, { roughness: 0.9 });
  }

  ball(radius: number, x: number, y: number, z: number, color: string, options: PieceOptions = {}, detail = 1, scale: [number, number, number] = [1, 1, 1]): this {
    return this.add(new THREE.IcosahedronGeometry(radius, detail), transform(x, y, z, 0, 0, 0, scale), color, options);
  }

  build(): VertexGeometry {
    return bake(this.parts);
  }
}

const DARK = '#23262c';
const GLASS = '#8fd0ea';
const SKIN = '#f0c49b';
const WOOD = '#8a6242';
const STONE = '#cfc6b4';
const STEEL = '#aab0b8';

/** 车的通用下半身：车身 + 四个轮子。车头朝 +Z。 */
function carBase(shape: Shape, width: number, length: number, bodyHeight: number, clearance: number, wheelRadius: number): void {
  shape.box(width, bodyHeight, length, 0, clearance + bodyHeight / 2, 0, '#ffffff', { tint: true, metallic: 0.3, roughness: 0.35 });
  const axle = length / 2 - length / 4;
  const half = width / 2 - 0.06;
  for (const [x, z] of [
    [-half, axle],
    [half, axle],
    [-half, -axle],
    [half, -axle],
  ]) {
    shape.wheel(wheelRadius, 0.24, x, wheelRadius, z, DARK);
  }
}

const PLACEHOLDERS: Readonly<Record<string, () => VertexGeometry>> = {
  person: () => {
    const shape = new Shape();
    const pants = '#33404f';
    for (const [x, limb] of [[-0.09, 1], [0.09, 2]] as const) {
      shape.box(0.14, 0.29, 0.15, x, 0.545, 0, pants, { limb });
      shape.box(0.13, 0.345, 0.14, x, 0.2125, 0, pants, { limb });
      shape.box(0.15, 0.09, 0.25, x, 0.045, 0.04, DARK, { limb });
    }
    shape.box(0.42, 0.52, 0.25, 0, 0.94, 0, '#ffffff', { tint: true, roughness: 0.9 });
    for (const [x, limb] of [[-0.235, 3], [0.235, 4]] as const) {
      shape.box(0.09, 0.24, 0.11, x, 1.065, 0, '#ffffff', { tint: true, roughness: 0.9, limb });
      shape.box(0.085, 0.21, 0.1, x, 0.825, 0, '#ffffff', { tint: true, roughness: 0.9, limb });
      shape.box(0.09, 0.1, 0.11, x, 0.675, 0, SKIN, { limb });
    }
    shape.ball(0.165, 0, 1.4, 0, SKIN, { roughness: 0.85 });
    shape.ball(0.175, 0, 1.43, -0.012, '#4a2f22', { roughness: 0.95 }, 1, [1, 0.97, 1.02]);
    return shape.build();
  },
  car: () => {
    const shape = new Shape();
    carBase(shape, 1.8, 4.3, 0.5, 0.3, 0.33);
    shape.box(1.62, 0.42, 2.1, 0, 1.01, -0.25, GLASS, { metallic: 0.2, roughness: 0.15 });
    shape.box(1.5, 0.07, 1.9, 0, 1.25, -0.25, '#ffffff', { tint: true, metallic: 0.3, roughness: 0.35 });
    for (const x of [-0.6, 0.6]) {
      shape.box(0.4, 0.14, 0.08, x, 0.62, 2.14, '#fff4c2', { roughness: 0.3 });
      shape.box(0.4, 0.14, 0.08, x, 0.62, -2.14, '#e6453c', { roughness: 0.3 });
    }
    return shape.build();
  },
  van: () => {
    const shape = new Shape();
    carBase(shape, 1.9, 4.7, 1.25, 0.32, 0.34);
    shape.box(1.72, 0.5, 0.5, 0, 1.82, 1.75, GLASS, { metallic: 0.2, roughness: 0.15 });
    shape.box(1.78, 0.08, 4.0, 0, 2.0, -0.2, '#ffffff', { tint: true, metallic: 0.3, roughness: 0.35 });
    return shape.build();
  },
  pickup: () => {
    const shape = new Shape();
    carBase(shape, 1.9, 4.8, 0.55, 0.4, 0.38);
    shape.box(1.7, 0.7, 1.7, 0, 1.4, 0.7, '#ffffff', { tint: true, metallic: 0.3, roughness: 0.35 });
    shape.box(1.55, 0.42, 1.5, 0, 1.42, 0.7, GLASS, { metallic: 0.2, roughness: 0.15 });
    shape.box(1.6, 0.5, 0.08, 0, 1.1, -0.2, DARK);
    return shape.build();
  },
  bus: () => {
    const shape = new Shape();
    carBase(shape, 2.4, 10, 2.3, 0.4, 0.45);
    shape.box(2.3, 0.8, 8.6, 0, 2.0, 0, GLASS, { metallic: 0.2, roughness: 0.15 });
    shape.box(2.42, 0.2, 10, 0, 2.72, 0, '#ffffff', { tint: true, metallic: 0.2, roughness: 0.4 });
    return shape.build();
  },
  tree: () => {
    const shape = new Shape();
    shape.cylinder(0.28, 3.2, 0, 0, 0, WOOD, { roughness: 0.95 }, 8, 0.2);
    shape.ball(2.1, 0, 4.7, 0, '#ffffff', { tint: true, roughness: 0.95 }, 1, [1, 0.92, 1]);
    shape.ball(1.4, 1.0, 5.6, 0.4, '#ffffff', { tint: true, roughness: 0.95 });
    shape.ball(1.3, -0.9, 5.4, -0.5, '#ffffff', { tint: true, roughness: 0.95 });
    return shape.build();
  },
  tree_small: () => {
    const shape = new Shape();
    shape.cylinder(0.16, 1.5, 0, 0, 0, WOOD, { roughness: 0.95 }, 8, 0.12);
    shape.ball(1.15, 0, 2.4, 0, '#ffffff', { tint: true, roughness: 0.95 }, 1, [1, 1.15, 1]);
    return shape.build();
  },
  palm: () => {
    const shape = new Shape();
    for (let i = 0; i < 4; i++) {
      shape.cylinder(0.17 - i * 0.02, 1.7, i * 0.16, i * 1.6, 0, '#9c7a55', { roughness: 0.95 }, 8);
    }
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      shape.box(0.6, 0.08, 2.6, 0.48 + Math.cos(angle) * 1.2, 6.6, Math.sin(angle) * 1.2, '#ffffff', { tint: true, roughness: 0.9 }, -angle);
    }
    return shape.build();
  },
  bush: () => {
    const shape = new Shape();
    shape.ball(0.85, 0, 0.6, 0, '#ffffff', { tint: true, roughness: 0.95 }, 1, [1.1, 0.8, 1]);
    shape.ball(0.55, 0.6, 0.45, 0.3, '#ffffff', { tint: true, roughness: 0.95 });
    return shape.build();
  },
  lamp: () => {
    const shape = new Shape();
    shape.cylinder(0.07, 5.4, 0, 0, 0, STEEL, { metallic: 0.6, roughness: 0.35 }, 8);
    shape.box(0.1, 0.1, 1.3, 0, 5.35, 0.55, STEEL, { metallic: 0.6, roughness: 0.35 });
    shape.box(0.34, 0.16, 0.6, 0, 5.3, 1.1, '#fff1c4', { roughness: 0.3 });
    return shape.build();
  },
  traffic: () => {
    const shape = new Shape();
    shape.cylinder(0.08, 3.6, 0, 0, 0, '#3d444d', { metallic: 0.4, roughness: 0.5 }, 8);
    shape.box(0.36, 0.95, 0.3, 0, 3.3, 0, '#2b2f36');
    for (const [index, color] of ['#e6453c', '#f6c033', '#43b02a'].entries()) {
      shape.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10), transform(0, 3.62 - index * 0.3, 0.16, Math.PI / 2), color, { roughness: 0.3 });
    }
    return shape.build();
  },
  hydrant: () => {
    const shape = new Shape();
    shape.cylinder(0.14, 0.55, 0, 0.05, 0, '#ffffff', { tint: true, roughness: 0.5 }, 10, 0.12);
    shape.cylinder(0.2, 0.08, 0, 0, 0, '#ffffff', { tint: true, roughness: 0.5 }, 10);
    shape.ball(0.13, 0, 0.66, 0, '#ffffff', { tint: true, roughness: 0.5 });
    for (const x of [-0.17, 0.17]) shape.add(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8), transform(x, 0.38, 0, 0, 0, Math.PI / 2), '#ffffff', { tint: true, roughness: 0.5 });
    return shape.build();
  },
  bench: () => {
    const shape = new Shape();
    shape.box(1.8, 0.07, 0.48, 0, 0.45, 0, '#ffffff', { tint: true, roughness: 0.8 });
    shape.box(1.8, 0.4, 0.06, 0, 0.72, -0.22, '#ffffff', { tint: true, roughness: 0.8 }, 0);
    for (const x of [-0.75, 0.75]) {
      shape.box(0.07, 0.42, 0.44, x, 0.21, 0, DARK, { metallic: 0.5, roughness: 0.5 });
    }
    return shape.build();
  },
  bin: () => {
    const shape = new Shape();
    shape.cylinder(0.28, 0.8, 0, 0, 0, '#ffffff', { tint: true, roughness: 0.6 }, 12, 0.31);
    shape.cylinder(0.33, 0.06, 0, 0.8, 0, DARK);
    return shape.build();
  },
  mailbox: () => {
    const shape = new Shape();
    shape.box(0.08, 0.8, 0.08, 0, 0.4, 0, DARK);
    shape.box(0.5, 0.5, 0.45, 0, 1.0, 0, '#ffffff', { tint: true, roughness: 0.5 });
    shape.box(0.4, 0.05, 0.02, 0, 1.05, 0.23, DARK);
    return shape.build();
  },
  cone: () => {
    const shape = new Shape();
    shape.box(0.36, 0.05, 0.36, 0, 0.025, 0, '#ffffff', { tint: true, roughness: 0.7 });
    shape.cylinder(0.15, 0.55, 0, 0.05, 0, '#ffffff', { tint: true, roughness: 0.6 }, 10, 0.03);
    shape.cylinder(0.115, 0.09, 0, 0.3, 0, '#ffffff', { roughness: 0.6 }, 10, 0.09);
    return shape.build();
  },
  bollard: () => {
    const shape = new Shape();
    shape.cylinder(0.09, 0.85, 0, 0, 0, '#ffffff', { tint: true, metallic: 0.5, roughness: 0.4 }, 10);
    shape.ball(0.09, 0, 0.85, 0, '#ffffff', { tint: true, metallic: 0.5, roughness: 0.4 });
    return shape.build();
  },
  planter: () => {
    const shape = new Shape();
    shape.box(1.1, 0.55, 1.1, 0, 0.275, 0, STONE, { roughness: 0.9 });
    shape.box(0.9, 0.05, 0.9, 0, 0.56, 0, '#5a4632');
    shape.ball(0.6, 0, 0.95, 0, '#ffffff', { tint: true, roughness: 0.95 }, 1, [1.2, 0.75, 1.2]);
    return shape.build();
  },
  kiosk: () => {
    const shape = new Shape();
    shape.box(2.4, 2.2, 2.0, 0, 1.1, 0, '#ffffff', { tint: true, roughness: 0.7 });
    shape.box(1.6, 0.7, 0.06, 0, 1.5, 1.02, '#2b2f36');
    shape.box(2.9, 0.1, 2.5, 0, 2.45, 0.15, '#ffffff', { tint: true, roughness: 0.7 });
    shape.box(2.6, 0.3, 2.2, 0, 2.35, 0, '#f4f1e8', { roughness: 0.6 });
    return shape.build();
  },
  shelter: () => {
    const shape = new Shape();
    for (const x of [-1.5, 1.5]) {
      for (const z of [-0.6, 0.6]) shape.box(0.1, 2.5, 0.1, x, 1.25, z, STEEL, { metallic: 0.6, roughness: 0.35 });
    }
    shape.box(3.4, 0.1, 1.7, 0, 2.55, 0, '#4a5160', { metallic: 0.3, roughness: 0.5 });
    shape.box(3.2, 1.6, 0.05, 0, 1.5, -0.62, GLASS, { metallic: 0.1, roughness: 0.15 });
    shape.box(1.8, 0.07, 0.45, 0, 0.5, -0.3, WOOD, { roughness: 0.8 });
    return shape.build();
  },
  fountain: () => {
    const shape = new Shape();
    shape.cylinder(2.6, 0.5, 0, 0, 0, STONE, { roughness: 0.9 }, 20, 2.45);
    shape.cylinder(2.3, 0.05, 0, 0.5, 0, '#58d6d0', { metallic: 0.2, roughness: 0.1 }, 20);
    shape.cylinder(0.35, 1.1, 0, 0.5, 0, STONE, { roughness: 0.9 }, 10);
    shape.cylinder(0.95, 0.18, 0, 1.5, 0, STONE, { roughness: 0.9 }, 14);
    shape.ball(0.2, 0, 1.8, 0, STONE, { roughness: 0.9 });
    return shape.build();
  },
  umbrella: () => {
    const shape = new Shape();
    shape.cylinder(0.04, 2.2, 0, 0, 0, WOOD, {}, 6);
    shape.cylinder(1.3, 0.5, 0, 1.75, 0, '#ffffff', { tint: true, roughness: 0.8 }, 10, 0.05);
    return shape.build();
  },
  boat: () => {
    const shape = new Shape();
    shape.box(1.8, 0.7, 4.0, 0, 0.55, -0.3, '#ffffff', { tint: true, metallic: 0.2, roughness: 0.4 });
    shape.add(new THREE.CylinderGeometry(0.9, 0.9, 0.7, 4), transform(0, 0.55, 1.7, 0, Math.PI / 4, 0, [0.98, 1, 1.25]), '#ffffff', { tint: true, metallic: 0.2, roughness: 0.4 });
    shape.box(1.5, 0.5, 1.3, 0, 1.1, -0.7, GLASS, { roughness: 0.15 });
    shape.box(0.5, 0.08, 0.5, 0, 0.94, 0.6, WOOD);
    return shape.build();
  },
};

export function placeholderGeometry(kind: string): VertexGeometry {
  const build = PLACEHOLDERS[kind];
  if (!build) throw new Error(`没有「${kind}」的占位形状`);
  return build();
}

// ---------------------------------------------------------------- Forma 模型

/**
 * 把 FILES 里列出的 Forma 模型全部读进来。一个都没列时直接返回空表（全部用占位形状）。
 * @param onDone 每读完一个模型回调一次，用来显示加载进度
 */
export async function loadGeometries(onDone?: (kind: string) => void): Promise<Map<string, VertexGeometry>> {
  const result = new Map<string, VertexGeometry>();
  const kinds = Object.keys(FILES);
  if (kinds.length === 0) return result;
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  await Promise.all(
    kinds.map(async (kind) => {
      const gltf = await loader.loadAsync(FILES[kind]);
      result.set(kind, bakeGltf(gltf.scene));
      onDone?.(kind);
    }),
  );
  return result;
}

/** GLB 场景 → 一块顶色几何体。部件名决定是否跟实例颜色变。 */
export function bakeGltf(scene: THREE.Object3D): VertexGeometry {
  scene.updateMatrixWorld(true);
  const parts: BakedPart[] = [];
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const color = material.color ?? new THREE.Color('#ffffff');
    if (!material.name) material.name = mesh.name;
    parts.push({
      geometry: mesh.geometry,
      matrix: mesh.matrixWorld.clone(),
      color: new THREE.Color(color.r, color.g, color.b),
      metallic: material.metalness ?? 0,
      roughness: material.roughness ?? 0.8,
      tintable: TINT_PREFIXES.some((prefix) => material.name.startsWith(prefix) || mesh.name.startsWith(prefix)),
      limb: PERSON_LIMBS[mesh.name] ?? 0,
    });
  });
  return bake(parts);
}
