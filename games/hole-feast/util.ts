import * as THREE from 'three';

/** 小工具：可复现的随机数、数学、往一块几何体里堆三角形。只用 Node 和浏览器都有的东西。 */

/** mulberry32：同一个种子给同一串随机数，城市布局靠它保持不变 */
export function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Random = () => number;

export function range(rand: Random, min: number, max: number): number {
  return min + (max - min) * rand();
}

export function pick<T>(rand: Random, list: readonly T[]): T {
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
}

export function chance(rand: Random, probability: number): boolean {
  return rand() < probability;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** 先慢后快 */
export function easeIn(t: number): number {
  return t * t;
}

/** 先快后慢 */
export function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

/** 按时间常数平滑地逼近目标值：每一帧调用一次 */
export function damp(current: number, target: number, timeConstant: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-dt / Math.max(1e-4, timeConstant)));
}

/** 按秒计的振荡，值在 0 到 1 之间 */
export function pulse(time: number, period: number): number {
  return 0.5 + 0.5 * Math.sin((time / period) * Math.PI * 2);
}

/** 地面材质的种类，和 Materials.ts 里的着色器一一对应 */
export const SURFACE = {
  asphalt: 0,
  pavement: 1,
  paint: 2,
  lawn: 3,
  sand: 4,
  stone: 5,
  water: 6,
  wood: 7,
  curb: 8,
} as const;

type Rgb = { readonly r: number; readonly g: number; readonly b: number };

/**
 * 把三角形攒成一块几何体：位置、法线、颜色、地面种类。
 * 传进来的颜色是 THREE.Color（线性值），直接写进顶点色。
 */
export class GeoBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly surfaces: number[] = [];

  /** 任意三角形；法线按「应该朝哪边」自动决定绕序，不用操心正反面 */
  triangle(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, nx: number, ny: number, nz: number, color: Rgb, surface: number): void {
    // (b - a) × (c - a) 和期望的法线方向相反时，交换 b、c
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    const crossX = uy * vz - uz * vy;
    const crossY = uz * vx - ux * vz;
    const crossZ = ux * vy - uy * vx;
    const facing = crossX * nx + crossY * ny + crossZ * nz;
    const p = this.positions;
    const n = this.normals;
    const c = this.colors;
    if (facing >= 0) {
      p.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    } else {
      p.push(ax, ay, az, cx, cy, cz, bx, by, bz);
    }
    for (let i = 0; i < 3; i++) {
      n.push(nx, ny, nz);
      c.push(color.r, color.g, color.b);
    }
    for (let i = 0; i < 3; i++) this.surfaces.push(surface);
  }

  /** 水平的矩形，法线朝上。(x0, z0) 是西北角，(x1, z1) 是东南角 */
  quad(x0: number, z0: number, x1: number, z1: number, y: number, color: Rgb, surface: number): void {
    this.triangle(x0, y, z0, x1, y, z0, x1, y, z1, 0, 1, 0, color, surface);
    this.triangle(x0, y, z0, x1, y, z1, x0, y, z1, 0, 1, 0, color, surface);
  }

  /** 凸多边形（扇形三角化），法线朝上 */
  polygon(points: ReadonlyArray<readonly [number, number]>, y: number, color: Rgb, surface: number): void {
    for (let i = 1; i + 1 < points.length; i++) {
      const [ax, az] = points[0];
      const [bx, bz] = points[i];
      const [cx, cz] = points[i + 1];
      this.triangle(ax, y, az, bx, y, bz, cx, y, cz, 0, 1, 0, color, surface);
    }
  }

  /** 圆盘，法线朝上 */
  disc(cx: number, cz: number, radius: number, y: number, color: Rgb, surface: number, segments = 24, stretchX = 1, stretchZ = 1): void {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      this.triangle(
        cx,
        y,
        cz,
        cx + Math.cos(a0) * radius * stretchX,
        y,
        cz + Math.sin(a0) * radius * stretchZ,
        cx + Math.cos(a1) * radius * stretchX,
        y,
        cz + Math.sin(a1) * radius * stretchZ,
        0,
        1,
        0,
        color,
        surface,
      );
    }
  }

  /** 竖直的侧面：从 (x0, z0) 到 (x1, z1) 的一条边，法线朝 (nx, nz) 那一侧 */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, nx: number, nz: number, color: Rgb, surface: number): void {
    this.triangle(x0, y0, z0, x1, y0, z1, x1, y1, z1, nx, 0, nz, color, surface);
    this.triangle(x0, y0, z0, x1, y1, z1, x0, y1, z0, nx, 0, nz, color, surface);
  }

  /**
   * 一块高出地面的板子（人行道、广场）：顶面用自己的颜色，四个侧面是路缘。
   * topColor 为空时只画侧面。
   */
  slab(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, topColor: Rgb | null, topSurface: number, sideColor: Rgb, sideSurface: number): void {
    if (topColor) this.quad(x0, z0, x1, z1, y1, topColor, topSurface);
    this.wall(x0, z0, x1, z0, y0, y1, 0, -1, sideColor, sideSurface);
    this.wall(x1, z0, x1, z1, y0, y1, 1, 0, sideColor, sideSurface);
    this.wall(x1, z1, x0, z1, y0, y1, 0, 1, sideColor, sideSurface);
    this.wall(x0, z1, x0, z0, y0, y1, -1, 0, sideColor, sideSurface);
  }

  /** 一条有宽度的带子（小路、车道线），沿一串中心点，法线朝上 */
  strip(center: ReadonlyArray<readonly [number, number]>, width: number, y: number, color: Rgb, surface: number): void {
    for (let i = 0; i + 1 < center.length; i++) {
      const [ax, az] = center[i];
      const [bx, bz] = center[i + 1];
      let dx = bx - ax;
      let dz = bz - az;
      const length = Math.hypot(dx, dz) || 1;
      dx /= length;
      dz /= length;
      const half = width / 2;
      const ox = -dz * half;
      const oz = dx * half;
      this.polygon(
        [
          [ax + ox, az + oz],
          [bx + ox, bz + oz],
          [bx - ox, bz - oz],
          [ax - ox, az - oz],
        ],
        y,
        color,
        surface,
      );
    }
  }

  get triangleCount(): number {
    return this.surfaces.length / 3;
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.surfaces, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** 复用一个向量做临时计算，免得每帧造一堆对象 */
export const scratch = {
  vector3: new THREE.Vector3(),
  matrix4: new THREE.Matrix4(),
  quaternion: new THREE.Quaternion(),
  euler: new THREE.Euler(),
  scale: new THREE.Vector3(1, 1, 1),
};

/** 把「位置 + 绕竖直轴的转角 + 缩放」写进一个矩阵 */
export function composeFlat(matrix: THREE.Matrix4, x: number, y: number, z: number, yaw: number, scale: number): THREE.Matrix4 {
  scratch.euler.set(0, yaw, 0);
  scratch.quaternion.setFromEuler(scratch.euler);
  scratch.vector3.set(x, y, z);
  scratch.scale.set(scale, scale, scale);
  return matrix.compose(scratch.vector3, scratch.quaternion, scratch.scale);
}

/** 每个实例的几何体：把一组「几何体 + 变换 + 材质参数」烘成带顶点色的一块，所有模型共用一个材质 */
export interface BakedPart {
  readonly geometry: THREE.BufferGeometry;
  readonly matrix: THREE.Matrix4;
  readonly color: Rgb;
  readonly metallic?: number;
  readonly roughness?: number;
  /** 这一部分跟随实例颜色变（车漆、衣服），其余部分保持原色 */
  readonly tintable?: boolean;
  /**
   * 会动的手脚：0 是身子，1、2 是两条腿，3、4 是两条胳膊（1 和 3 在同一侧）。
   * 着色器按它决定这一截绕哪个关节转（见 Materials.ts 的行人步态）。
   */
  readonly limb?: number;
}

/** 顶点色的模型几何体：position / normal / aColor / aMat / aTint，没有分组，一个材质画完 */
export interface VertexGeometry extends THREE.BufferGeometry {
  readonly aColor: THREE.Float32BufferAttribute;
  readonly aMat: THREE.Float32BufferAttribute;
  readonly aTint: THREE.Float32BufferAttribute;
  /** 只有带手脚的模型（行人）才有：每个顶点属于哪一截 */
  readonly aLimb?: THREE.Float32BufferAttribute;
}

export function bake(parts: readonly BakedPart[]): VertexGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const mats: number[] = [];
  const tints: number[] = [];
  const limbs: number[] = [];
  const normalMatrix = new THREE.Matrix3();
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  for (const part of parts) {
    const positionAttribute = part.geometry.getAttribute('position');
    const normalAttribute = part.geometry.getAttribute('normal');
    if (!positionAttribute || !normalAttribute) continue;
    normalMatrix.getNormalMatrix(part.matrix);
    const index = part.geometry.getIndex();
    const count = index ? index.count : positionAttribute.count;
    const push = (x: number, y: number, z: number) => {
      positions.push(x, y, z);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(part.color.r, part.color.g, part.color.b);
      mats.push(part.metallic ?? 0, part.roughness ?? 0.8);
      tints.push(part.tintable ? 1 : 0);
      limbs.push(part.limb ?? 0);
    };
    for (let i = 0; i < count; i++) {
      const vertex = index ? index.getX(i) : i;
      point.fromBufferAttribute(positionAttribute, vertex).applyMatrix4(part.matrix);
      normal.fromBufferAttribute(normalAttribute, vertex).applyMatrix3(normalMatrix).normalize();
      push(point.x, point.y, point.z);
    }
  }
  const geometry = new THREE.BufferGeometry() as VertexGeometry;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  const aColor = new THREE.Float32BufferAttribute(colors, 3);
  const aMat = new THREE.Float32BufferAttribute(mats, 2);
  const aTint = new THREE.Float32BufferAttribute(tints, 1);
  geometry.setAttribute('aColor', aColor);
  geometry.setAttribute('aMat', aMat);
  geometry.setAttribute('aTint', aTint);
  Object.defineProperty(geometry, 'aColor', { value: aColor });
  Object.defineProperty(geometry, 'aMat', { value: aMat });
  Object.defineProperty(geometry, 'aTint', { value: aTint });
  // 会动的手脚：只有行人这一种模型带
  if (parts.some((part) => (part.limb ?? 0) > 0)) {
    const aLimb = new THREE.Float32BufferAttribute(limbs, 1);
    geometry.setAttribute('aLimb', aLimb);
    Object.defineProperty(geometry, 'aLimb', { value: aLimb });
  }
  geometry.computeBoundingSphere();
  geometry.boundingBox = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute);
  return geometry;
}

/** 造一个 BakedPart 用的变换矩阵 */
export function transform(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, scale: number | [number, number, number] = 1): THREE.Matrix4 {
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s[0], s[1], s[2]));
}

export function rgb(hex: string): THREE.Color {
  return new THREE.Color(hex);
}

/** sRGB 的十六进制颜色转线性值的三元组，给不走 THREE.Color 的地方用 */
export function linearRgb(hex: string): [number, number, number] {
  const color = new THREE.Color(hex);
  return [color.r, color.g, color.b];
}
