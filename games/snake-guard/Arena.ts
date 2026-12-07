import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTrack, allLayouts, TrackPath, type TrackColours, type TrackPoint } from './Track';

/**
 * 场地：草地、河、圆台（来自 Forma 模型），四周的树、灌木、石头，跑道带，还有灯光。
 *
 * 各关共用同一块场地，换关时只换赛道和配色（主题）。
 */

/** 一套配色 */
export interface Theme {
  readonly name: string;
  readonly track: TrackColours;
  readonly grass: number;
  readonly sand: number;
  readonly water: number;
  /** 蛇的配色沿色相环转多少（0 到 1）：0 是模型原本的紫色 */
  readonly snakeHue: number;
  /** 树叶的配色转多少 */
  readonly leafHue: number;
  /** 半球光：天空色、地面色、强度 */
  readonly sky: number;
  readonly ground: number;
  readonly ambient: number;
  /** 太阳：颜色、强度 */
  readonly sun: number;
  readonly sunPower: number;
  /** 画面四角以外露出来的底色 */
  readonly backdrop: number;
};

/** 三套主题轮着来，每过几关换一次 */
export const THEMES: readonly Theme[] = [
  {
    name: '草坪',
    track: { top: 0xf6e27a, edge: 0xd9ae3c },
    grass: 0x7acb33,
    sand: 0xefdca0,
    water: 0x55b8ba,
    snakeHue: 0,
    leafHue: 0,
    sky: 0xffffff,
    ground: 0x7da55a,
    ambient: 1.1,
    sun: 0xfff3d8,
    sunPower: 1.7,
    backdrop: 0x4f8f2a,
  },
  {
    name: '秋野',
    track: { top: 0xf4cf96, edge: 0xcf8f4c },
    grass: 0xd2b43a,
    sand: 0xf0dcae,
    water: 0x5aa7b8,
    snakeHue: 0.28,
    leafHue: 0.09,
    sky: 0xfff1dc,
    ground: 0xb09248,
    ambient: 1.05,
    sun: 0xffd9a6,
    sunPower: 1.85,
    backdrop: 0xb08a2a,
  },
  {
    name: '夜幕',
    track: { top: 0xe9e4d0, edge: 0x8b93ad },
    grass: 0x3d8f80,
    sand: 0xd9d2a6,
    water: 0x356f9f,
    snakeHue: -0.2,
    leafHue: -0.16,
    sky: 0xc4dcff,
    ground: 0x2b4a5c,
    ambient: 1.15,
    sun: 0xd6e6ff,
    sunPower: 1.45,
    backdrop: 0x1e3d4f,
  },
];

const UP = new THREE.Vector3(0, 1, 0);

/** 把 base 的色相转一圈之后写进 out。在 sRGB 空间里转，看起来才是均匀的 */
export function shiftHue(base: THREE.Color, hue: number, out: THREE.Color): THREE.Color {
  if (hue === 0) return out.copy(base);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl, THREE.SRGBColorSpace);
  return out.setHSL((hsl.h + hue + 1) % 1, hsl.s, hsl.l, THREE.SRGBColorSpace);
}

/** 找出模型里所有会换色的材质，记下它们原本的颜色 */
function collectPaint(group: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const found: THREE.MeshStandardMaterial[] = [];
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
    const material = object.material;
    if (!(material instanceof THREE.MeshStandardMaterial) || found.includes(material)) return;
    material.userData.base = material.color.clone();
    found.push(material);
  });
  return found;
}

/** 一件摆好的装饰物 */
interface Placement {
  x: number;
  z: number;
  rotation: number;
  size: number;
}

/** 地面上的一块区域 */
interface Zone {
  readonly x: readonly [number, number];
  readonly z: readonly [number, number];
}

/** 可复现的伪随机数：同一个种子每次摆出一样的场地 */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** 河在游戏坐标里大致是从 (43, -4) 流到 (10, 22) 的一条斜线。返回一点到这条线的横向距离 */
function distanceToRiver(x: number, z: number): number {
  return Math.abs(x - (43 - (z + 4) * 1.269));
}

/** 把一批同样的模型（几十棵树）按材质合并成几个网格，绘制次数从上百次降到几次 */
function mergeProps(placements: readonly Placement[], model: THREE.Object3D, parent: THREE.Object3D): void {
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const place = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  model.updateMatrixWorld(true);

  for (const item of placements) {
    place.compose(
      position.set(item.x, 0, item.z),
      quaternion.setFromAxisAngle(UP, item.rotation),
      scale.setScalar(item.size),
    );
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
      const geometry = object.geometry.clone().applyMatrix4(world.multiplyMatrices(place, object.matrixWorld));
      const bucket = buckets.get(object.material);
      if (bucket) bucket.push(geometry);
      else buckets.set(object.material, [geometry]);
    });
  }

  for (const [material, geometries] of buckets) {
    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
}

export class Arena {
  readonly group = new THREE.Group();
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;
  private readonly land: THREE.MeshStandardMaterial[];
  private readonly leaves: THREE.MeshStandardMaterial[] = [];
  private readonly scenery = new THREE.Group();
  private track: THREE.Group | null = null;
  private readonly disposables: { dispose(): void }[] = [];

  constructor(
    arenaModel: THREE.Group,
    props: Readonly<Record<'tree' | 'bush' | 'rock', THREE.Group>>,
  ) {
    this.land = collectPaint(arenaModel);
    this.group.add(arenaModel);

    for (const model of Object.values(props)) {
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
        const material = object.material;
        if (!material.name.startsWith('leaf') || this.leaves.includes(material)) return;
        material.userData.base = material.color.clone();
        this.leaves.push(material);
      });
    }
    this.buildScenery(props);
    this.group.add(this.scenery);

    // 灯光：半球光打底，一盏带阴影的太阳。数值和模型预览页一致，效果以那里为准
    this.hemisphere = new THREE.HemisphereLight(0xffffff, 0x7da55a, 1.1);
    this.sun = new THREE.DirectionalLight(0xfff3d8, 1.7);
    this.sun.position.set(-20, 44, 16);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -42;
    this.sun.shadow.camera.right = 42;
    this.sun.shadow.camera.top = 42;
    this.sun.shadow.camera.bottom = -42;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 140;
    this.sun.shadow.bias = -0.0005;
    this.group.add(this.hemisphere, this.sun, this.sun.target);
  }

  /** 换一关：换跑道和配色 */
  setStage(points: readonly TrackPoint[], theme: Theme): void {
    if (this.track) {
      this.group.remove(this.track);
      for (const mesh of this.track.children) {
        if (mesh instanceof THREE.Mesh) mesh.geometry.dispose();
        const material = (mesh as THREE.Mesh).material;
        if (material instanceof THREE.Material) material.dispose();
      }
    }
    this.track = buildTrack(points, theme.track);
    this.group.add(this.track);

    for (const material of this.land) {
      const base = material.userData.base as THREE.Color;
      if (material.name === 'grass') material.color.setHex(theme.grass);
      else if (material.name === 'sand') material.color.setHex(theme.sand);
      else if (material.name === 'water') material.color.setHex(theme.water);
      else shiftHue(base, 0, material.color);
    }
    for (const material of this.leaves) shiftHue(material.userData.base as THREE.Color, theme.leafHue, material.color);
    this.hemisphere.color.setHex(theme.sky);
    this.hemisphere.groundColor.setHex(theme.ground);
    this.hemisphere.intensity = theme.ambient;
    this.sun.color.setHex(theme.sun);
    this.sun.intensity = theme.sunPower;
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }

  /**
   * 四周的树、灌木、石头。每一关的赛道形状不同，所以摆放的位置要同时避开三种赛道，
   * 另外不压圆台、不泡在河里。
   */
  private buildScenery(props: Readonly<Record<'tree' | 'bush' | 'rock', THREE.Group>>): void {
    const paths = allLayouts().map((layout) => new TrackPath(layout.points));
    const random = createRandom(20261206);
    const clear = (x: number, z: number, margin: number) =>
      Math.hypot(x, z) > 6 &&
      distanceToRiver(x, z) > 4.6 &&
      paths.every((path) => path.distanceTo(x, z) > margin);

    const scatter = (model: 'tree' | 'bush' | 'rock', count: number, zone: Zone, size: readonly [number, number], margin: number) => {
      const placements: Placement[] = [];
      for (let tries = 0; placements.length < count && tries < count * 60; tries++) {
        const x = THREE.MathUtils.lerp(zone.x[0], zone.x[1], random());
        const z = THREE.MathUtils.lerp(zone.z[0], zone.z[1], random());
        if (!clear(x, z, margin)) continue;
        placements.push({ x, z, rotation: random() * Math.PI * 2, size: THREE.MathUtils.lerp(size[0], size[1], random()) });
      }
      mergeProps(placements, props[model], this.scenery);
    };

    // 远处一圈树林把画面的上边挡住，左边和右上各一小片，灌木沿着河岸
    scatter('tree', 34, { x: [-48, 48], z: [-33, -21] }, [0.85, 1.5], 4.2);
    scatter('tree', 9, { x: [-52, -28], z: [-20, 14] }, [0.8, 1.35], 4.2);
    scatter('tree', 7, { x: [26, 50], z: [-22, -6] }, [0.8, 1.3], 4.2);
    scatter('bush', 7, { x: [-46, -23], z: [14, 24] }, [0.9, 1.5], 2.8);
    scatter('bush', 6, { x: [27, 43], z: [11, 21] }, [0.9, 1.5], 2.8);
    scatter('rock', 16, { x: [-40, 40], z: [-27, 21] }, [0.35, 1.0], 2.4);

    this.scenery.traverse((object) => {
      if (object instanceof THREE.Mesh) this.disposables.push(object.geometry);
    });
  }
}
