import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PATH_STEP, type PathSample, type TrackPath } from './Path';
import { RIM_X } from './Profile';

/** 海面高度 */
export const SEA_LEVEL = 0;
/** 泻湖和岛外的水道挖到这个深度 */
const LAGOON_DEPTH = 2.6;

const UP = new THREE.Vector3(0, 1, 0);
const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const scale = new THREE.Vector3();
const quaternion = new THREE.Quaternion();

function smoothstep(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

/** 固定种子的伪随机数，场景每次生成都一样 */
function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** 终点海岛的地形：一个矮穹顶，最后一段滑道从挖开的泻湖水道上方滑进终点湖 */
class IslandShape {
  readonly centerX: number;
  readonly centerZ: number;
  readonly radius = 150;
  readonly lagoonX: number;
  readonly lagoonZ: number;
  readonly lagoonRadius = 48;
  private readonly channel: Float64Array;

  constructor(path: TrackPath) {
    const sample: PathSample = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0, width: 1 };
    // 岛心放在最后一个直角弯的圆心：滑道沿着岛的一条弦进来，拐弯后滑进岛心的泻湖
    let cornerIndex = path.count - 1;
    let cornerTurn = 0;
    for (let i = path.count - 320; i < path.count - 24; i++) {
      const a = headingAt(path, i - 12);
      const b = headingAt(path, i + 12);
      const turn = Math.atan2(Math.sin(b - a), Math.cos(b - a));
      if (Math.abs(turn) > Math.abs(cornerTurn)) {
        cornerTurn = turn;
        cornerIndex = i;
      }
    }
    path.at(cornerIndex * PATH_STEP, sample);
    const horizontal = Math.hypot(sample.tx, sample.tz);
    const turnRadius = 24 / Math.max(0.05, Math.abs(cornerTurn));
    // 转角为负是左转，圆心在滑道左侧
    const sideSign = cornerTurn < 0 ? 1 : -1;
    this.centerX = sample.x + (sample.tz / horizontal) * turnRadius * sideSign;
    this.centerZ = sample.z - (sample.tx / horizontal) * turnRadius * sideSign;

    // 最后 260 米的中心线：泻湖水道沿着它挖
    const from = Math.max(0, path.length - 260);
    const points = Math.ceil((path.length - from) / 4) + 1;
    this.channel = new Float64Array(points * 2);
    for (let i = 0; i < points; i++) {
      path.at(Math.min(path.length, from + i * 4), sample);
      this.channel[i * 2] = sample.x;
      this.channel[i * 2 + 1] = sample.z;
    }
    path.at(path.length, sample);
    this.lagoonX = sample.x + (sample.tx / Math.hypot(sample.tx, sample.tz)) * 30;
    this.lagoonZ = sample.z + (sample.tz / Math.hypot(sample.tx, sample.tz)) * 30;
  }

  /** 到泻湖水道中心线的水平距离 */
  channelDistance(x: number, z: number): number {
    let best = Infinity;
    for (let i = 0; i < this.channel.length; i += 2) {
      const dx = x - this.channel[i];
      const dz = z - this.channel[i + 1];
      const distance = dx * dx + dz * dz;
      if (distance < best) best = distance;
    }
    return Math.max(0, Math.sqrt(best) - 2);
  }

  /** 岛上这一点的地面高度 */
  height(x: number, z: number): number {
    const radius = Math.hypot(x - this.centerX, z - this.centerZ);
    if (radius > this.radius + 18) return -7;
    let height = radius < this.radius ? 6.5 * (1 - (radius / this.radius) ** 2) ** 2 : -7 * smoothstep((radius - this.radius) / 18);
    const channel = smoothstep((34 - this.channelDistance(x, z)) / 18);
    const lagoonDistance = Math.hypot(x - this.lagoonX, z - this.lagoonZ);
    const lagoon = smoothstep((this.lagoonRadius - lagoonDistance) / 24);
    const cut = Math.max(channel, lagoon);
    return height - (height + LAGOON_DEPTH) * cut;
  }

  /** 支柱脚下是什么：岛上是地形，岛外是海床 */
  ground(x: number, z: number): number {
    const radius = Math.hypot(x - this.centerX, z - this.centerZ);
    return radius < this.radius + 18 ? this.height(x, z) : -3;
  }
}

function headingAt(path: TrackPath, index: number): number {
  const base = Math.min(path.count - 1, Math.max(0, index)) * 3;
  return Math.atan2(path.tangents[base + 2], path.tangents[base]);
}

/** 一个几何体的所有实例合成一次绘制 */
class Instances {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
  private readonly capacity: number;
  private cursor = 0;

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number, shadows = true) {
    this.capacity = capacity;
    this.mesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(geometry, material, capacity);
    this.mesh.count = 0;
    // 实例散在整条赛道上，按包围球裁剪会整块消失
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = shadows;
  }

  add(x: number, y: number, z: number, sx: number, sy: number, sz: number, rotationY = 0, color?: THREE.Color): void {
    if (this.cursor >= this.capacity) return;
    matrix.compose(position.set(x, y, z), quaternion.setFromAxisAngle(UP, rotationY), scale.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.cursor, matrix);
    if (color) this.mesh.setColorAt(this.cursor, color);
    this.cursor++;
    this.mesh.count = this.cursor;
  }

  finish(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/**
 * 低多边形椰子树：树干、树冠、六片叶子、两颗椰子，合并成一个带顶点色的几何体。
 * 原来的 CSG 模型一棵 4000 多个面，种满海岛以后手机扛不住；远处看的树用 150 个面就够了。
 */
function makePalmGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (geometry: THREE.BufferGeometry, color: string): void => {
    const shade = new THREE.Color(color);
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = shade.r;
      colors[i * 3 + 1] = shade.g;
      colors[i * 3 + 2] = shade.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  };
  // 原点在树干脚下
  const trunk = new THREE.CylinderGeometry(0.13, 0.24, 3.4, 7, 1);
  trunk.translate(0, 1.7, 0);
  paint(trunk, '#8b5e3c');
  const crown = new THREE.SphereGeometry(0.26, 6, 4);
  crown.translate(0, 3.4, 0);
  paint(crown, '#7a5234');
  for (let i = 0; i < 6; i++) {
    // 叶子是一根压扁的圆锥，尖朝外，从树顶往外垂
    const leaf = new THREE.ConeGeometry(0.42, 2.3, 3, 1);
    leaf.rotateX(Math.PI / 2);
    leaf.scale(1, 0.18, 1);
    leaf.translate(0, 0, 1);
    leaf.rotateX(0.5);
    leaf.rotateY((i / 6) * Math.PI * 2);
    leaf.translate(0, 3.42, 0);
    paint(leaf, i % 2 === 0 ? '#3fbf72' : '#2fa862');
  }
  for (const [x, y, z] of [[0.24, 3.18, 0.1], [-0.16, 3.2, -0.22]]) {
    const coconut = new THREE.SphereGeometry(0.16, 5, 3);
    coconut.translate(x, y, z);
    paint(coconut, '#6b442b');
  }
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('椰子树几何体合并失败');
  return merged;
}

/**
 * 滑道之外的世界：海面、终点海岛、终点门、支柱、云和浮空岛。
 * 重复的东西（椰子树、石头、云）全部走 InstancedMesh，手机上也只有几十次绘制。
 */
export class Scenery {
  readonly group = new THREE.Group();
  private readonly island: IslandShape;
  private readonly sky: THREE.Mesh;
  private readonly sunGlow: THREE.Sprite;
  private readonly seaTexture: THREE.CanvasTexture;
  private readonly sunGlowOffset = new THREE.Vector3(-300, 96, -140);
  private readonly palms: Instances;
  private readonly disposables: { dispose(): void }[] = [];

  constructor(path: TrackPath, finishDistance: number, arch: THREE.Object3D) {
    this.island = new IslandShape(path);
    this.seaTexture = makeSeaTexture();
    this.disposables.push(this.seaTexture);
    const palmGeometry = makePalmGeometry();
    const palmMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
    this.palms = new Instances(palmGeometry, palmMaterial, 150);
    this.own(palmGeometry, palmMaterial);
    this.group.add(this.palms.mesh);

    this.buildSea();
    this.buildIsland();
    this.buildFinish(path, finishDistance, arch);
    this.buildPillars(path);
    this.buildClouds(path);
    this.buildSkyIslands(path);
    this.palms.finish();
    this.sky = this.buildSky();
    this.sunGlow = this.buildSunGlow();
  }

  /** 天空球和太阳光晕跟着相机走，永远不会穿帮 */
  follow(cameraPosition: THREE.Vector3): void {
    this.sky.position.copy(cameraPosition);
    this.sunGlow.position.copy(cameraPosition).add(this.sunGlowOffset);
  }

  animate(dt: number): void {
    this.seaTexture.offset.x = (this.seaTexture.offset.x + dt * 0.004) % 1;
    this.seaTexture.offset.y = (this.seaTexture.offset.y + dt * 0.006) % 1;
  }

  dispose(): void {
    this.palms.mesh.dispose();
    for (const item of this.disposables) item.dispose();
  }

  private own(...items: { dispose(): void }[]): void {
    this.disposables.push(...items);
  }

  /** 海面：一大块半透明的水，能看到岛边的浅滩 */
  private buildSea(): void {
    this.seaTexture.repeat.set(120, 120);
    const geometry = new THREE.PlaneGeometry(3400, 3400);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshStandardMaterial({
      map: this.seaTexture,
      transparent: true,
      opacity: 0.88,
      roughness: 0.2,
      metalness: 0.05,
      emissive: 0x1d7fb0,
      emissiveIntensity: 0.22,
    });
    this.own(geometry, material);
    const sea = new THREE.Mesh(geometry, material);
    sea.position.set(this.island.centerX, SEA_LEVEL, this.island.centerZ);
    this.group.add(sea);
  }

  /** 终点海岛：地形一格一格按高度上色（湿地 → 沙滩 → 草地），再种上椰林、石头、小屋 */
  private buildIsland(): void {
    const { island } = this;
    const size = island.radius + 22;
    const segments = 84;
    const vertices = (segments + 1) * (segments + 1);
    const positions = new Float32Array(vertices * 3);
    const colors = new Float32Array(vertices * 3);
    const wet = new THREE.Color('#cdb97e');
    const sand = new THREE.Color('#f8e0aa');
    const lightGrass = new THREE.Color('#9ad77f');
    const grass = new THREE.Color('#55b75d');
    const color = new THREE.Color();

    for (let i = 0; i <= segments; i++) {
      for (let j = 0; j <= segments; j++) {
        const x = island.centerX - size + (2 * size * i) / segments;
        const z = island.centerZ - size + (2 * size * j) / segments;
        const y = island.height(x, z);
        const vertex = i * (segments + 1) + j;
        positions[vertex * 3] = x;
        positions[vertex * 3 + 1] = y;
        positions[vertex * 3 + 2] = z;
        if (y < 1) color.copy(wet).lerp(sand, smoothstep((y + 0.9) / 1.6));
        else if (y < 2.4) color.copy(sand).lerp(lightGrass, smoothstep((y - 1) / 1.4));
        else color.copy(lightGrass).lerp(grass, smoothstep((y - 2.4) / 2.2));
        colors[vertex * 3] = color.r;
        colors[vertex * 3 + 1] = color.g;
        colors[vertex * 3 + 2] = color.b;
      }
    }
    const indices: number[] = [];
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < segments; j++) {
        const a = i * (segments + 1) + j;
        const b = a + 1;
        const c = (i + 1) * (segments + 1) + j;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    this.own(geometry, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // 岛上的摆设
    const random = makeRandom(20241207);
    const bushes = new Instances(
      new THREE.SphereGeometry(1, 9, 7),
      new THREE.MeshStandardMaterial({ color: 0x4fbf63, roughness: 0.9 }),
      70,
    );
    const boulders = new Instances(
      new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: 0xb97c4d, roughness: 1 }),
      30,
    );
    const hutWalls = new Instances(
      new THREE.BoxGeometry(3.4, 2.4, 3),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
      8,
    );
    const hutRoofs = new Instances(
      new THREE.ConeGeometry(3, 1.8, 4),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
      8,
    );
    const hutColors = [new THREE.Color('#f3e3c3'), new THREE.Color('#ffd9a8'), new THREE.Color('#e9f4ff')];
    const roofColors = [new THREE.Color('#d9534f'), new THREE.Color('#2d6cdf'), new THREE.Color('#ff8f3f')];
    this.own(bushes.mesh.geometry, bushes.mesh.material, boulders.mesh.geometry, boulders.mesh.material);
    this.own(hutWalls.mesh.geometry, hutWalls.mesh.material, hutRoofs.mesh.geometry, hutRoofs.mesh.material);
    this.group.add(bushes.mesh, boulders.mesh, hutWalls.mesh, hutRoofs.mesh);
    const props = this.beachProps();

    let palms = 0;
    let huts = 0;
    let umbrellas = 0;
    // 在岛上来回撒点，按地面高度决定放什么
    for (let attempt = 0; attempt < 2600; attempt++) {
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random()) * island.radius * 0.97;
      const x = island.centerX + Math.cos(angle) * distance;
      const z = island.centerZ + Math.sin(angle) * distance;
      const y = island.height(x, z);
      const clearance = island.channelDistance(x, z);
      const pick = random();
      // 泻湖边的沙滩：遮阳伞和沙滩球
      if (y > 0.15 && y < 0.9 && clearance > 20 && distance > island.radius * 0.62 && pick < 0.2 && umbrellas < 12) {
        umbrellas++;
        props.add(x, y, z, random() * Math.PI * 2);
        continue;
      }
      if (clearance < 21) continue;
      if (y > -0.5 && y < 0.6 && pick < 0.1) {
        boulders.add(x, y + 0.2, z, 1.2 + random() * 1.6, 0.9 + random(), 1.1 + random() * 1.3, random() * 3);
      } else if (y > 0.7 && y < 5.4 && pick < 0.42 && palms < 96) {
        palms++;
        const size = 1 + random() * 0.5;
        this.palms.add(x, y, z, size, size, size, random() * Math.PI * 2);
      } else if (y > 0.8 && y < 5 && pick < 0.62) {
        bushes.add(x, y + 0.3, z, 1.2 + random() * 0.9, 0.7 + random() * 0.4, 1.1 + random() * 0.8, random() * 3);
      } else if (y > 2.6 && y < 5.2 && clearance > 34 && pick < 0.66 && huts < 6) {
        const rotation = random() * Math.PI * 2;
        hutWalls.add(x, y + 1.2, z, 1, 1, 1, rotation, hutColors[huts % hutColors.length]);
        hutRoofs.add(x, y + 3.3, z, 1, 1, 1, rotation + Math.PI / 4, roofColors[huts % roofColors.length]);
        huts++;
      }
    }
    bushes.finish();
    boulders.finish();
    hutWalls.finish();
    hutRoofs.finish();
    props.finish();
  }

  /** 遮阳伞和沙滩球，岛上的沙滩和浮空岛共用 */
  private beachProps(): { add(x: number, y: number, z: number, rotation: number): void; finish(): void } {
    const poles = new Instances(
      new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
      40,
    );
    const canopies = new Instances(
      new THREE.ConeGeometry(2.4, 0.9, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
      40,
    );
    const balls = new Instances(
      new THREE.SphereGeometry(0.7, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
      40,
    );
    const canopyColors = [new THREE.Color('#ff5d73'), new THREE.Color('#2d6cdf'), new THREE.Color('#ffd23f'), new THREE.Color('#22c55e')];
    const ballColors = [new THREE.Color('#ff5d73'), new THREE.Color('#ffd23f'), new THREE.Color('#22c55e'), new THREE.Color('#a855f7')];
    this.own(poles.mesh.geometry, poles.mesh.material, canopies.mesh.geometry, canopies.mesh.material);
    this.own(balls.mesh.geometry, balls.mesh.material);
    this.group.add(poles.mesh, canopies.mesh, balls.mesh);
    let count = 0;
    return {
      add: (x, y, z, rotation) => {
        poles.add(x, y + 1.6, z, 1, 1, 1);
        canopies.add(x, y + 3.25, z, 1, 1, 1, rotation, canopyColors[count % canopyColors.length]);
        balls.add(x + 2.4, y + 0.7, z + 0.8, 1, 1, 1, 0, ballColors[count % ballColors.length]);
        count++;
      },
      finish: () => {
        poles.finish();
        canopies.finish();
        balls.finish();
      },
    };
  }

  /** 终点门和 FINISH 横幅，柱子下面接两根木桩插进泻湖 */
  private buildFinish(path: TrackPath, finishDistance: number, arch: THREE.Object3D): void {
    const sample: PathSample = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0, width: 1 };
    path.at(finishDistance, sample);
    const tangent = new THREE.Vector3(sample.tx, sample.ty, sample.tz);
    const side = new THREE.Vector3(sample.tz, 0, -sample.tx).normalize();
    const up = new THREE.Vector3().crossVectors(tangent, side).normalize();
    const point = new THREE.Vector3(sample.x, sample.y, sample.z);
    const basis = new THREE.Matrix4().makeBasis(side, up, tangent);
    const rotation = new THREE.Quaternion().setFromRotationMatrix(basis);

    // 模型柱子在 ±5.3 米；新滑道的沿口在 ±5.5 米，放大一些让柱子落在滑道外面
    const size = 1.32;
    arch.scale.setScalar(size);
    arch.position.copy(point);
    arch.quaternion.copy(rotation);
    arch.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    this.group.add(arch);

    const pilingGeometry = new THREE.CylinderGeometry(0.3, 0.34, 1, 8);
    const pilingMaterial = new THREE.MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.9 });
    this.own(pilingGeometry, pilingMaterial);
    const piling = new Instances(pilingGeometry, pilingMaterial, 2);
    for (const sign of [-1, 1]) {
      const x = point.x + side.x * 5.3 * size * sign;
      const z = point.z + side.z * 5.3 * size * sign;
      const ground = Math.min(-0.2, this.island.ground(x, z)) - 0.4;
      const top = point.y + 0.1;
      piling.add(x, (ground + top) / 2, z, 1, top - ground, 1);
    }
    piling.finish();
    this.group.add(piling.mesh);

    const bannerTexture = makeBannerTexture();
    const bannerGeometry = new THREE.PlaneGeometry(11.2, 1.3);
    const bannerMaterial = new THREE.MeshBasicMaterial({ map: bannerTexture, side: THREE.DoubleSide, transparent: true });
    this.own(bannerTexture, bannerGeometry, bannerMaterial);
    const banner = new THREE.Mesh(bannerGeometry, bannerMaterial);
    banner.position.copy(point).addScaledVector(up, 4.5 * size).addScaledVector(tangent, -0.5);
    // 横幅正面朝向来车的方向，玩家看到的是正的 FINISH
    banner.quaternion.copy(rotation).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI));
    this.group.add(banner);

    // 终点湖里一圈浮标
    const buoyGeometry = new THREE.SphereGeometry(0.55, 10, 8);
    const buoyMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    this.own(buoyGeometry, buoyMaterial);
    const buoys = new Instances(buoyGeometry, buoyMaterial, 20, false);
    const red = new THREE.Color('#ff5d5d');
    const white = new THREE.Color('#ffffff');
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const x = this.island.lagoonX + Math.cos(angle) * (this.island.lagoonRadius - 4);
      const z = this.island.lagoonZ + Math.sin(angle) * (this.island.lagoonRadius - 4);
      if (this.island.height(x, z) > -0.8) continue;
      buoys.add(x, SEA_LEVEL + 0.1, z, 1, 1.3, 1, 0, i % 2 === 0 ? red : white);
    }
    buoys.finish();
    this.group.add(buoys.mesh);
  }

  /** 滑道下面的支柱：每隔一段在两侧各立一根，穿过下方滑道的位置跳过 */
  private buildPillars(path: TrackPath): void {
    const geometry = new THREE.CylinderGeometry(0.28, 0.36, 1, 8);
    const material = new THREE.MeshStandardMaterial({ color: 0xe4edf5, roughness: 0.7 });
    this.own(geometry, material);
    const pillars = new Instances(geometry, material, 220);
    const sample: PathSample = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0, width: 1 };

    for (let distance = 12; distance < path.length - 3; distance += 16) {
      // 断道的缺口前后不立柱子
      if (!path.isSolid(distance - 6) || !path.isSolid(distance + 6)) continue;
      path.at(distance, sample);
      const horizontal = Math.hypot(sample.tx, sample.tz);
      const sideX = sample.tz / horizontal;
      const sideZ = -sample.tx / horizontal;
      for (const sign of [-1, 1]) {
        const x = sample.x + sideX * RIM_X * 0.72 * sample.width * sign;
        const z = sample.z + sideZ * RIM_X * 0.72 * sample.width * sign;
        const ground = this.island.ground(x, z);
        const top = sample.y - 0.3;
        if (top - ground < 1.2) continue;
        // 下方有没有别的滑道：有的话这根柱子会穿过去
        let blocked = false;
        for (let i = 0; i < path.count && !blocked; i += 2) {
          const base = i * 3;
          if (path.positions[base + 1] > sample.y - 0.6) continue;
          const dx = path.positions[base] - x;
          const dz = path.positions[base + 2] - z;
          if (dx * dx + dz * dz < 81) blocked = true;
        }
        if (blocked) continue;
        pillars.add(x, (ground + top) / 2, z, 1, top - ground, 1);
      }
    }
    pillars.finish();
    this.group.add(pillars.mesh);
  }

  /** 大朵大朵的云：滑道高的地方飘在下面像云海，低的地方飘在上面 */
  private buildClouds(path: TrackPath): void {
    const geometry = new THREE.SphereGeometry(1, 10, 7);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
      emissive: 0xcaf3ff,
      emissiveIntensity: 0.12,
    });
    this.own(geometry, material);
    const clouds = new Instances(geometry, material, 170, false);
    const sample: PathSample = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0, width: 1 };
    const random = makeRandom(77);
    const count = 56;
    for (let i = 0; i < count; i++) {
      path.at(((i + 0.4) / count) * path.length, sample);
      const horizontal = Math.hypot(sample.tx, sample.tz);
      const sideX = sample.tz / horizontal;
      const sideZ = -sample.tx / horizontal;
      const sideSign = i % 2 === 0 ? 1 : -1;
      const high = sample.y > 46;
      const offset = (high ? 34 : 46) + ((i * 17) % 46);
      const back = -20 + ((i * 13) % 46);
      const baseX = sample.x + sideX * offset * sideSign - sample.tx * back;
      const baseZ = sample.z + sideZ * offset * sideSign - sample.tz * back;
      // 别的路段可能正好从这里经过（螺旋环的对面、下面的出口），离滑道太近的云不要
      let clear = true;
      for (let k = 0; k < path.count && clear; k += 4) {
        const dx = path.positions[k * 3] - baseX;
        const dz = path.positions[k * 3 + 2] - baseZ;
        if (dx * dx + dz * dz < 3000) clear = false;
      }
      if (!clear) continue;
      const baseY = high ? sample.y - 16 - ((i * 11) % 22) : sample.y + 28 + (i % 3) * 10;
      for (let j = 0; j < 3; j++) {
        const size = 5 + ((i * 7 + j * 13) % 8) + random() * 2;
        clouds.add(
          baseX + j * 4.2 - 4.2,
          baseY + Math.sin(j * 1.7) * 1.1,
          baseZ + Math.cos(j * 2.1) * 1.8,
          size,
          size * 0.46,
          size * 0.72,
        );
      }
    }
    clouds.finish();
    this.group.add(clouds.mesh);
  }

  /** 天空浮岛：沙地、岩石底座、椰子树，只放在滑道前半段的高处 */
  private buildSkyIslands(path: TrackPath): void {
    const sand = new THREE.MeshStandardMaterial({ color: 0xf6dca4, roughness: 0.95 });
    const rock = new THREE.MeshStandardMaterial({ color: 0xb97c4d, roughness: 1 });
    const grass = new THREE.MeshStandardMaterial({ color: 0x63c76f, roughness: 0.9 });
    const tops = new Instances(new THREE.CylinderGeometry(1, 0.94, 1.5, 16), sand, 14);
    const domes = new Instances(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), sand, 14);
    const bases = new Instances(new THREE.CylinderGeometry(0.93, 0.2, 1, 10, 2), rock, 14);
    const boulders = new Instances(new THREE.DodecahedronGeometry(1, 0), rock, 30);
    const bushes = new Instances(new THREE.SphereGeometry(1, 9, 7), grass, 45);
    for (const item of [tops, domes, bases, boulders, bushes]) {
      this.own(item.mesh.geometry);
      this.group.add(item.mesh);
    }
    this.own(sand, rock, grass);
    const props = this.beachProps();
    const sample: PathSample = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0, width: 1 };
    const random = makeRandom(4242);
    let placed = 0;

    for (let i = 0; i < 12 && placed < 12; i++) {
      const distance = 60 + (i / 12) * (path.length - 500);
      path.at(distance, sample);
      if (sample.y < 38) continue;
      const horizontal = Math.hypot(sample.tx, sample.tz);
      const sideX = sample.tz / horizontal;
      const sideZ = -sample.tx / horizontal;
      const sideSign = i % 2 === 0 ? 1 : -1;
      const radius = 11 + ((i * 7) % 8);
      const offset = radius + 26 + (i % 3) * 9;
      const x = sample.x + sideX * offset * sideSign - sample.tx * ((i * 13) % 30);
      const z = sample.z + sideZ * offset * sideSign - sample.tz * ((i * 13) % 30);
      const y = sample.y - 13 - (i % 4) * 6;
      // 不能压到滑道任何一段
      let clear = true;
      for (let k = 0; k < path.count && clear; k += 2) {
        const base = k * 3;
        const trackY = path.positions[base + 1];
        if (trackY < y - 24 || trackY > y + 6) continue;
        const dx = path.positions[base] - x;
        const dz = path.positions[base + 2] - z;
        if (dx * dx + dz * dz < (radius + 9) ** 2) clear = false;
      }
      if (!clear) continue;
      placed++;

      tops.add(x, y - 0.75, z, radius, 1, radius);
      domes.add(x, y, z, radius * 0.99, radius * 0.13, radius * 0.99);
      const rockHeight = 12 + (i % 4) * 4;
      bases.add(x, y - 0.75 - rockHeight / 2, z, radius, rockHeight, radius);
      for (let j = 0; j < 2; j++) {
        const angle = (j / 2) * Math.PI * 2 + i;
        boulders.add(
          x + Math.cos(angle) * radius * 0.62,
          y - 1.6 - (j % 2) * 2.2,
          z + Math.sin(angle) * radius * 0.62,
          2 + (j % 2),
          2.6 + (j % 3),
          2.1,
          i + j,
        );
      }
      for (let j = 0; j < 3; j++) {
        const angle = (j / 3) * Math.PI * 2 + i * 0.8;
        bushes.add(
          x + Math.cos(angle) * radius * 0.62,
          y + 0.25,
          z + Math.sin(angle) * radius * 0.62,
          1.8 + (j % 2),
          1.1,
          1.6 + (j % 3),
        );
      }
      const palmCount = 2 + (i % 2);
      for (let j = 0; j < palmCount; j++) {
        const angle = (j / palmCount) * Math.PI * 2 + i * 1.3;
        const size = 0.8 + ((i + j) % 4) * 0.12;
        this.palms.add(x + Math.cos(angle) * radius * 0.55, y, z + Math.sin(angle) * radius * 0.55, size, size, size, random() * 6);
      }
      if (i % 2 === 0) props.add(x + radius * 0.28, y, z - radius * 0.18, i * 2.1);
    }
    for (const item of [tops, domes, bases, boulders, bushes]) item.finish();
    props.finish();
  }

  /** 渐变天空球，跟着相机走 */
  private buildSky(): THREE.Mesh {
    const texture = makeSkyTexture();
    const geometry = new THREE.SphereGeometry(1300, 32, 18);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.own(texture, geometry, material);
    const sky = new THREE.Mesh(geometry, material);
    sky.renderOrder = -1;
    this.group.add(sky);
    return sky;
  }

  /** 天空里的太阳光晕 */
  private buildSunGlow(): THREE.Sprite {
    const texture = makeSunTexture();
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      opacity: 0.62,
    });
    this.own(texture, material);
    const glow = new THREE.Sprite(material);
    glow.scale.setScalar(92);
    this.group.add(glow);
    return glow;
  }
}

/** 渐变天空：上方深一点的蓝，靠近地平线变成浅青和奶油色（和雾的颜色接上） */
function makeSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, '#1e8fe0');
    gradient.addColorStop(0.42, '#5fc8ff');
    gradient.addColorStop(0.5, '#c9eeff');
    gradient.addColorStop(0.56, '#d9f3ff');
    gradient.addColorStop(1, '#bfe6f2');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** 太阳光晕的贴图 */
function makeSunTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,235,0.95)');
    gradient.addColorStop(0.2, 'rgba(255,244,190,0.7)');
    gradient.addColorStop(0.55, 'rgba(255,224,140,0.22)');
    gradient.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 可平铺的海面纹理：深浅蓝相间的涌浪和零星的白沫 */
function makeSeaTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#35aee2';
    ctx.fillRect(0, 0, size, size);
    ctx.lineCap = 'round';
    for (let row = 0; row < 16; row++) {
      ctx.strokeStyle = row % 3 === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(150,232,255,0.4)';
      ctx.lineWidth = 2 + (row % 3) * 2;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 5) {
        const y = row * 16 + Math.sin(x / 26 + row * 1.9) * 5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 50; i++) {
      const x = (i * 71) % size;
      const y = (i * 113) % size;
      ctx.fillStyle = `rgba(255,255,255,${0.2 + (i % 4) * 0.08})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.6 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 终点横幅：蓝底、金色描边字 */
function makeBannerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 64);
    gradient.addColorStop(0, '#2d6cdf');
    gradient.addColorStop(1, '#173a8a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 64);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 506, 58);
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#8a4b00';
    ctx.strokeText('FINISH', 256, 34);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('FINISH', 256, 34);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
