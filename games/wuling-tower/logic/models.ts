/**
 * 程序化几何造型：8 名英雄、10 种怪物（含 4 个 BOSS）。
 * 零外部资源；每位英雄有独立的剪影（体型 / 头饰 / 手持武器 / 配色）。
 * 怪物用「零件表 → 合并成 2 个网格（卡通实体 + 自发光）」+ 1 层反向外壳墨线构建：
 * 单只怪只有 3 次 draw call，才能在几十只同屏时仍保持卡通勾边与帧率。
 * 零件定位全部相对头部 / 躯干球体推导，眼睛沿「上-前」方向贴在头面，60° 俯视也看得见。
 * 合并后把包围盒写进 userData.footprint，战斗逻辑用它算占位半径与鼻尖到防线的距离。
 * 共享几何与材质由 Battlefield 统一登记释放。
 */
import * as THREE from 'three';
import type { HeroDef } from '../data/heroes';
import type { MonsterDef } from '../data/monsters';

export interface Registry {
  track<T extends { dispose(): void }>(item: T): T;
}

/** 把几何体 / 材质 / 纹理登记进来，dispose 时统一释放 */
export class DisposableRegistry implements Registry {
  private readonly items: { dispose(): void }[] = [];

  track<T extends { dispose(): void }>(item: T): T {
    this.items.push(item);
    return item;
  }

  dispose(): void {
    for (const item of this.items) item.dispose();
    this.items.length = 0;
  }
}

// ---------- 小工具 ----------

function stdMat(
  registry: Registry,
  color: number,
  opts: { emissive?: number; intensity?: number; roughness?: number; metalness?: number } = {},
): THREE.MeshStandardMaterial {
  return registry.track(
    new THREE.MeshStandardMaterial({
      color,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.intensity ?? 0,
      roughness: opts.roughness ?? 0.5,
      metalness: opts.metalness ?? 0.1,
    }),
  );
}

function mesh(
  registry: Registry,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const m = new THREE.Mesh(registry.track(geo), mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  return m;
}

function ringOf(
  build: (index: number, count: number) => THREE.Object3D,
  count: number,
  radius: number,
  y: number,
): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const item = build(i, count);
    item.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    group.add(item);
  }
  return group;
}

const GOLD = 0xffc85a;
const SKIN = 0xffe3c2;
const EYE_DARK = 0x241a12;

/** 英雄的小脸：两只深色眼珠贴在头部正面（headY 为头心高度） */
function heroEyes(group: THREE.Group, registry: Registry, headY: number, z = 0.152): void {
  const mat = stdMat(registry, EYE_DARK, { roughness: 0.3 });
  const geo = new THREE.SphereGeometry(0.026, 6, 5);
  const left = mesh(registry, geo, mat, [-0.05, headY + 0.02, z]);
  left.castShadow = false;
  const right = mesh(registry, geo, mat, [0.05, headY + 0.02, z]);
  right.castShadow = false;
  group.add(left, right);
}

// ---------- 英雄 ----------

/** 英雄造型：底座 + 独立剪影（体型 / 头饰 / 武器按英雄定制） */
export function buildHero(def: HeroDef, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const color = new THREE.Color(def.color).getHex();
  const dark = new THREE.Color(def.color).multiplyScalar(0.4).getHex();
  const bodyMat = stdMat(registry, color, { emissive: color, intensity: 0.22, roughness: 0.45 });
  const darkMat = stdMat(registry, dark, { roughness: 0.6 });
  const glowMat = stdMat(registry, color, { emissive: color, intensity: 0.9, roughness: 0.3 });
  const goldMat = stdMat(registry, GOLD, { emissive: GOLD, intensity: 0.35, metalness: 0.4, roughness: 0.35 });

  // 底座：圆盘 + 发光环
  group.add(
    mesh(registry, new THREE.CylinderGeometry(0.42, 0.5, 0.12, 18), stdMat(registry, 0x1c2434, { roughness: 0.8 }), [
      0,
      0.06,
      0,
    ]),
  );
  group.add(
    mesh(registry, new THREE.TorusGeometry(0.44, 0.025, 6, 24), glowMat, [0, 0.12, 0], [Math.PI / 2, 0, 0]),
  );

  const headGeo = () => new THREE.SphereGeometry(0.17, 12, 10);
  const headMat = stdMat(registry, SKIN, { roughness: 0.6 });

  switch (def.id) {
    // 灼灼：尖顶法师帽 + 火焰法杖
    case 'zhuozhuo': {
      group.add(mesh(registry, new THREE.ConeGeometry(0.26, 0.55, 10), bodyMat, [0, 0.42, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.76, 0]));
      heroEyes(group, registry, 0.76);
      group.add(mesh(registry, new THREE.TorusGeometry(0.17, 0.035, 6, 14), darkMat, [0, 0.85, 0], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.16, 0.34, 10), darkMat, [0.02, 1.02, 0], [0.12, 0, 0]));
      const staff = mesh(
        registry,
        new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6),
        stdMat(registry, 0x6a3a22, { roughness: 0.7 }),
        [0.3, 0.58, 0.1],
        [0.1, 0, -0.08],
      );
      staff.name = 'weapon';
      group.add(staff);
      group.add(mesh(registry, new THREE.ConeGeometry(0.1, 0.24, 8), glowMat, [0.27, 1.0, 0.08]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [-0.22, 0.55, 0.14]));
      break;
    }

    // 鸣雷：高瘦猎手 + 角盔 + 手弩
    case 'minlei': {
      const body = mesh(registry, new THREE.CapsuleGeometry(0.19, 0.36, 4, 12), bodyMat, [0, 0.52, 0]);
      body.scale.set(1, 1.12, 0.85);
      group.add(body);
      group.add(mesh(registry, headGeo(), headMat, [0, 0.92, 0]));
      heroEyes(group, registry, 0.92);
      group.add(mesh(registry, new THREE.SphereGeometry(0.165, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), darkMat, [0, 0.94, 0]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.05, 0.2, 6), goldMat, [-0.16, 1.04, 0], [0, 0, 0.9]));
      group.add(mesh(registry, new THREE.ConeGeometry(0.05, 0.2, 6), goldMat, [0.16, 1.04, 0], [0, 0, -0.9]));
      // 手弩：托身 + 弓臂
      const crossbow = mesh(registry, new THREE.BoxGeometry(0.07, 0.07, 0.4), darkMat, [0.24, 0.62, 0.16]);
      crossbow.name = 'weapon';
      group.add(crossbow);
      group.add(mesh(registry, new THREE.CylinderGeometry(0.024, 0.024, 0.4, 6), goldMat, [0.24, 0.62, 0.36], [0, 0, Math.PI / 2]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [0.24, 0.62, 0.38]));
      break;
    }

    // 蔓蔓：圆润德鲁伊 + 花冠叶裙，手持光叶
    case 'manman': {
      const body = mesh(registry, new THREE.SphereGeometry(0.25, 12, 10), bodyMat, [0, 0.5, 0]);
      body.scale.set(1, 0.95, 0.9);
      group.add(body);
      group.add(mesh(registry, new THREE.TorusGeometry(0.26, 0.07, 6, 14), darkMat, [0, 0.34, 0], [Math.PI / 2 - 0.35, 0, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.84, 0]));
      heroEyes(group, registry, 0.84);
      group.add(mesh(registry, new THREE.SphereGeometry(0.06, 8, 6), goldMat, [0, 1.02, 0]));
      group.add(
        ringOf(
          () => mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), bodyMat, [0, 0, 0]),
          5,
          0.1,
          1.02,
        ),
      );
      const leaf = mesh(registry, new THREE.OctahedronGeometry(0.09), glowMat, [0.28, 0.58, 0.16]);
      leaf.name = 'orb';
      group.add(leaf);
      group.add(
        mesh(registry, new THREE.ConeGeometry(0.05, 0.16, 5), darkMat, [-0.13, 1.0, 0], [0, 0, 1.1]),
      );
      break;
    }

    // 阿凛：兜帽冰法 + 冰晶法杖
    case 'alin': {
      group.add(mesh(registry, new THREE.ConeGeometry(0.23, 0.5, 10), bodyMat, [0, 0.42, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.76, 0]));
      heroEyes(group, registry, 0.76);
      group.add(mesh(registry, new THREE.ConeGeometry(0.17, 0.3, 9), darkMat, [0, 0.95, -0.03], [-0.25, 0, 0]));
      const staff = mesh(
        registry,
        new THREE.CylinderGeometry(0.032, 0.032, 0.8, 6),
        stdMat(registry, 0x2a4a66, { roughness: 0.6 }),
        [0.29, 0.56, 0.1],
        [0.08, 0, -0.06],
      );
      staff.name = 'weapon';
      group.add(staff);
      group.add(mesh(registry, new THREE.OctahedronGeometry(0.12), glowMat, [0.26, 0.98, 0.08]));
      group.add(mesh(registry, new THREE.OctahedronGeometry(0.06), glowMat, [0.42, 0.86, 0.06]));
      group.add(mesh(registry, new THREE.OctahedronGeometry(0.05), glowMat, [0.12, 0.92, 0.1]));
      break;
    }

    // 晞晞：白袍圣辉 + 头顶光环 + 掌心光球
    case 'xixi': {
      const robeMat = stdMat(registry, 0xf2ecff, { roughness: 0.55 });
      group.add(mesh(registry, new THREE.ConeGeometry(0.25, 0.54, 10), robeMat, [0, 0.43, 0]));
      group.add(mesh(registry, new THREE.TorusGeometry(0.18, 0.03, 6, 14), bodyMat, [0, 0.56, 0], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.8, 0]));
      heroEyes(group, registry, 0.8);
      group.add(mesh(registry, new THREE.TorusGeometry(0.13, 0.026, 6, 16), goldMat, [0, 1.12, 0], [Math.PI / 2, 0, 0]));
      const orb = mesh(registry, new THREE.SphereGeometry(0.1, 10, 8), goldMat, [0, 0.62, 0.24]);
      orb.name = 'orb';
      group.add(orb);
      group.add(mesh(registry, new THREE.SphereGeometry(0.08, 8, 6), robeMat, [-0.24, 0.66, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.08, 8, 6), robeMat, [0.24, 0.66, 0]));
      break;
    }

    // 轰隆：宽体重炮手 + 肩扛迫击炮 + 弹带
    case 'honglong': {
      const body = mesh(registry, new THREE.CapsuleGeometry(0.24, 0.3, 4, 12), bodyMat, [0, 0.5, 0]);
      body.scale.set(1.25, 1, 1.05);
      group.add(body);
      group.add(mesh(registry, headGeo(), headMat, [0, 0.9, 0]));
      heroEyes(group, registry, 0.9);
      group.add(mesh(registry, new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), darkMat, [0, 0.9, 0]));
      group.add(mesh(registry, new THREE.CylinderGeometry(0.015, 0.015, 0.16, 5), goldMat, [0.1, 1.08, 0]));
      // 迫击炮管：斜扛在右肩
      const mortar = mesh(registry, new THREE.CylinderGeometry(0.13, 0.15, 0.52, 10), darkMat, [0.32, 0.74, -0.05], [-0.9, 0, 0]);
      mortar.name = 'weapon';
      group.add(mortar);
      group.add(mesh(registry, new THREE.TorusGeometry(0.13, 0.03, 6, 12), goldMat, [0.32, 0.94, -0.2], [-0.9 + Math.PI / 2, 0, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.08, 8, 6), glowMat, [0.32, 0.56, 0.1]));
      // 胸前弹带
      for (let i = 0; i < 3; i += 1) {
        group.add(mesh(registry, new THREE.BoxGeometry(0.09, 0.07, 0.05), stdMat(registry, 0x3a3226, { roughness: 0.8 }), [-0.12 + i * 0.12, 0.44 - i * 0.05, 0.24]));
      }
      break;
    }

    // 小棘：毒刺猎手 + 背刺 + 尾刺
    case 'xiaoji': {
      const body = mesh(registry, new THREE.CapsuleGeometry(0.19, 0.34, 4, 12), bodyMat, [0, 0.5, 0]);
      body.scale.set(0.9, 1.05, 0.9);
      group.add(body);
      group.add(mesh(registry, headGeo(), headMat, [0, 0.88, 0]));
      heroEyes(group, registry, 0.88);
      for (let i = 0; i < 3; i += 1) {
        group.add(mesh(registry, new THREE.ConeGeometry(0.06, 0.2, 5), darkMat, [0, 0.62 + i * 0.14, -0.2 + i * 0.03], [-0.5, 0, 0]));
      }
      const tail = mesh(registry, new THREE.ConeGeometry(0.05, 0.3, 6), darkMat, [0, 0.42, -0.3], [1.1, 0, 0]);
      tail.name = 'tail';
      group.add(tail);
      group.add(mesh(registry, new THREE.SphereGeometry(0.06, 8, 6), glowMat, [0, 0.3, -0.42]));
      break;
    }

    // 奇奇：双触角电球使 + 掌心电球
    case 'qiqi': {
      group.add(mesh(registry, new THREE.ConeGeometry(0.22, 0.46, 10), bodyMat, [0, 0.4, 0]));
      group.add(mesh(registry, new THREE.TorusGeometry(0.15, 0.03, 6, 14), darkMat, [0, 0.52, 0], [Math.PI / 2, 0, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.76, 0]));
      heroEyes(group, registry, 0.76);
      group.add(mesh(registry, new THREE.CylinderGeometry(0.018, 0.018, 0.26, 5), darkMat, [-0.08, 1.0, 0]));
      group.add(mesh(registry, new THREE.CylinderGeometry(0.018, 0.018, 0.26, 5), darkMat, [0.08, 1.0, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [-0.08, 1.15, 0]));
      group.add(mesh(registry, new THREE.SphereGeometry(0.05, 8, 6), glowMat, [0.08, 1.15, 0]));
      const orbL = mesh(registry, new THREE.SphereGeometry(0.075, 8, 6), glowMat, [-0.26, 0.6, 0.14]);
      orbL.name = 'orb';
      const orbR = mesh(registry, new THREE.SphereGeometry(0.075, 8, 6), glowMat, [0.26, 0.6, 0.14]);
      orbR.name = 'orb';
      group.add(orbL, orbR);
      break;
    }

    default: {
      group.add(mesh(registry, new THREE.CapsuleGeometry(0.22, 0.34, 4, 10), bodyMat, [0, 0.45, 0]));
      group.add(mesh(registry, headGeo(), headMat, [0, 0.82, 0]));
      heroEyes(group, registry, 0.82);
      break;
    }
  }

  // 记录可动件的基准变换，攻击动作结束后按它回位
  group.traverse((child) => {
    if (child.name === 'weapon' || child.name === 'tail' || child.name === 'orb') {
      child.userData.basePos = child.position.clone();
      child.userData.baseRot = child.rotation.clone();
      child.userData.baseScale = child.scale.clone();
    }
  });

  return group;
}

// ---------- 卡通怪物（零件表 → 实体 + 自发光 + 墨线） ----------

interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  /** true = 自发光层（眼睛 / 熔核 / 晶体），用无光照材质 */
  glow?: boolean;
  /** 需要单独驱动的部件（翅膀 / 浮空符文）：同名零件会合并成一个子 Group，便于做动作 */
  part?: 'wingL' | 'wingR' | 'runes';
}

function concatGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let count = 0;
  for (const g of geos) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  let offset = 0;
  for (const g of geos) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, offset * 3);
    nor.set(g.attributes.normal.array as Float32Array, offset * 3);
    col.set(g.attributes.color.array as Float32Array, offset * 3);
    offset += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

/**
 * 墨线外壳：把实体网格的每个顶点沿「同位置顶点平均法线」外扩固定厚度。
 * 用平均法线而不是原始法线，硬边（方块 / 棱锥）处墨线不会裂开；
 * 用固定厚度而不是整体缩放，细长零件也能得到粗细一致的描边。
 */
function buildInkGeometry(src: THREE.BufferGeometry, width: number): THREE.BufferGeometry {
  const pos = src.attributes.position.array as Float32Array;
  const nor = src.attributes.normal.array as Float32Array;
  const count = pos.length / 3;
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < count; i += 1) {
    const key = `${Math.round(pos[i * 3] * 400)},${Math.round(pos[i * 3 + 1] * 400)},${Math.round(pos[i * 3 + 2] * 400)}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(i);
    else buckets.set(key, [i]);
  }
  const smooth = new Float32Array(pos.length);
  for (const bucket of buckets.values()) {
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (const i of bucket) {
      nx += nor[i * 3];
      ny += nor[i * 3 + 1];
      nz += nor[i * 3 + 2];
    }
    const len = Math.hypot(nx, ny, nz) || 1;
    for (const i of bucket) {
      smooth[i * 3] = (nx / len) * width;
      smooth[i * 3 + 1] = (ny / len) * width;
      smooth[i * 3 + 2] = (nz / len) * width;
    }
  }
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 1) out[i] = pos[i] + smooth[i];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
  return geo;
}

/** 卡通套件：四阶色带 + 墨线材质，整局共用（材质 / 纹理只建一份） */
interface ToonKit {
  ink: THREE.MeshBasicMaterial;
  body: THREE.MeshToonMaterial;
}

const TOON_KITS = new WeakMap<Registry, ToonKit>();

function toonKit(registry: Registry): ToonKit {
  const cached = TOON_KITS.get(registry);
  if (cached) return cached;
  // 四阶亮度带：暗面 / 暗过渡 / 亮过渡 / 亮面，NearestFilter 让过渡变成硬边色块
  const steps = new Uint8Array([96, 96, 100, 255, 170, 170, 176, 255, 226, 226, 232, 255, 255, 255, 255, 255]);
  const gradient = registry.track(new THREE.DataTexture(steps, 4, 1, THREE.RGBAFormat));
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  const ink = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x120e1a, side: THREE.BackSide, fog: true }),
  );
  // MeshToonMaterial 的辐照度不除 π，同样灯光下比 Standard 亮一档；
  // 用材质色压回正常曝光，卡通色块才不会发白
  const body = registry.track(
    new THREE.MeshToonMaterial({ color: 0xb8b8b8, vertexColors: true, gradientMap: gradient }),
  );
  const kit: ToonKit = { ink, body };
  TOON_KITS.set(registry, kit);
  return kit;
}

/** 零件表 → Group（卡通实体网格 + 自发光网格 + 反向外壳墨线）。
 *  带 part 标记的零件会单独成组（翅膀 / 符文），其余合并成一组，
 *  这样一只怪仍然是「少量网格」，需要动的部件也还有自己的枢轴。 */
function bakeParts(parts: readonly Part[], registry: Registry, inkWidth: number): THREE.Group {
  const kit = toonKit(registry);
  const root = new THREE.Group();
  const buckets = new Map<string, Part[]>();
  for (const part of parts) {
    const key = part.part ?? 'body';
    const list = buckets.get(key);
    if (list) list.push(part);
    else buckets.set(key, [part]);
  }

  for (const [name, list] of buckets) {
    const target = name === 'body' ? root : new THREE.Group();
    if (name !== 'body') {
      target.name = name;
      root.add(target);
    }
    buildMerged(list, kit, registry, inkWidth, target);
  }

  // 记录包围盒：战斗逻辑用它算占位半径与「鼻尖到防线」的距离
  const box = new THREE.Box3().setFromObject(root);
  root.userData.footprint = {
    rx: Math.max(Math.abs(box.min.x), box.max.x),
    back: Math.max(0.05, -box.min.z),
    front: Math.max(0.05, box.max.z),
    height: Math.max(0.2, box.max.y),
  };
  return root;
}

/** 一组零件 → 3 个网格（实体 / 墨线 / 自发光），挂到 target 下 */
function buildMerged(
  parts: readonly Part[],
  kit: ToonKit,
  registry: Registry,
  inkWidth: number,
  target: THREE.Group,
): void {
  const solid: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();

  for (const part of parts) {
    const src = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    euler.set(part.rot?.[0] ?? 0, part.rot?.[1] ?? 0, part.rot?.[2] ?? 0);
    quat.setFromEuler(euler);
    position.set(part.pos[0], part.pos[1], part.pos[2]);
    scale.set(part.scale?.[0] ?? 1, part.scale?.[1] ?? 1, part.scale?.[2] ?? 1);
    matrix.compose(position, quat, scale);
    src.applyMatrix4(matrix);
    const n = src.attributes.position.count;
    color.set(part.color);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    src.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (part.glow ? glow : solid).push(src);
    part.geo.dispose();
  }

  if (solid.length > 0) {
    const geo = concatGeos(solid);
    const body = new THREE.Mesh(geo, kit.body);
    body.castShadow = true;
    target.add(body);
    const outline = new THREE.Mesh(registry.track(buildInkGeometry(geo, inkWidth)), kit.ink);
    outline.castShadow = false;
    outline.receiveShadow = false;
    target.add(outline);
  }
  if (glow.length > 0) {
    const lit = new THREE.Mesh(
      concatGeos(glow),
      registry.track(new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })),
    );
    target.add(lit);
  }
}

/** 俯视 60° 也能看清的大眼睛：眼白 + 瞳孔 + 高光，沿「上-前」方向贴在头球表面 */
function bigEyes(
  parts: Part[],
  head: [number, number, number],
  r: number,
  opts: { spread?: number; eye?: number; tilt?: number; pupil?: number; sclera?: number } = {},
): void {
  const spread = opts.spread ?? 0.46;
  const eyeR = r * (opts.eye ?? 0.32);
  const tilt = opts.tilt ?? 0.5;
  const sclera = opts.sclera ?? 0xfffdf4;
  const pupil = opts.pupil ?? 0x231a26;
  for (const side of [-1, 1]) {
    const dir = new THREE.Vector3(side * spread, tilt + 0.25, 1).normalize();
    const cx = head[0] + dir.x * r * 0.84;
    const cy = head[1] + dir.y * r * 0.84;
    const cz = head[2] + dir.z * r * 0.84;
    parts.push({ geo: new THREE.SphereGeometry(eyeR, 10, 8), color: sclera, pos: [cx, cy, cz], glow: true });
    parts.push({
      geo: new THREE.SphereGeometry(eyeR * 0.5, 8, 6),
      color: pupil,
      pos: [cx + dir.x * eyeR * 0.6, cy + dir.y * eyeR * 0.6, cz + dir.z * eyeR * 0.6],
      glow: true,
    });
    parts.push({
      geo: new THREE.SphereGeometry(eyeR * 0.19, 6, 5),
      color: 0xffffff,
      pos: [
        cx + dir.x * eyeR * 0.95 - eyeR * 0.24,
        cy + dir.y * eyeR * 0.95 + eyeR * 0.24,
        cz + dir.z * eyeR * 0.95,
      ],
      glow: true,
    });
  }
}

/** 单只怪物的造型：按行为定制剪影，全部零件落在 y ≥ 0，尺寸随 def.size 缩放 */
export function buildMonster(def: MonsterDef, registry: Registry): THREE.Group {
  // 小怪在俯视镜头下偏小，整体放大一点更醒目（BOSS 本来就占屏幕，不再放大）
  const s = def.size * (def.boss ? 1 : 1.14);
  const base = new THREE.Color(def.color);
  const main = base.clone().lerp(new THREE.Color(0xffffff), 0.05).getHex();
  const light = base.clone().lerp(new THREE.Color(0xfff3dc), 0.62).getHex();
  const dark = base.clone().multiplyScalar(0.55).getHex();
  const parts: Part[] = [];

  switch (def.behavior) {
    // 冲锋崽：圆滚滚的橙色小野猪，低头顶角往前拱
    case 'rusher': {
      const bodyY = s * 0.42;
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.56, 14, 10),
        color: main,
        pos: [0, bodyY, -s * 0.04],
        scale: [1.06, 0.94, 1.1],
      });
      // 背上一道浅色鬃毛（俯视时是辨识点）
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.34, 12, 9),
        color: light,
        pos: [0, bodyY + s * 0.24, -s * 0.2],
        scale: [0.66, 0.5, 1.15],
      });
      // 后臀
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.32, 12, 9),
        color: main,
        pos: [0, s * 0.44, -s * 0.46],
        scale: [1, 0.92, 1],
      });
      const hr = s * 0.42;
      const headY = s * 0.6;
      const headZ = s * 0.44;
      parts.push({
        geo: new THREE.SphereGeometry(hr, 14, 10),
        color: main,
        pos: [0, headY, headZ],
        scale: [1.04, 0.98, 1],
      });
      // 浅色口鼻
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.2, 10, 8),
        color: light,
        pos: [0, headY - s * 0.08, headZ + s * 0.36],
        scale: [1.35, 0.72, 0.82],
      });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.045, 6, 5),
          color: 0x2a1410,
          pos: [side * s * 0.08, headY - s * 0.03, headZ + s * 0.51],
          glow: true,
        });
        // 獠牙：从口鼻两侧向上外翻，越大越像野猪
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.115, s * 0.36, 6),
          color: 0xfffaf0,
          pos: [side * s * 0.33, headY - s * 0.06, headZ + s * 0.2],
          rot: [-1.0, 0, side * 0.72],
        });
        // 耳朵
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.16, s * 0.36, 6),
          color: dark,
          pos: [side * s * 0.36, headY + hr * 0.6, headZ - s * 0.08],
          rot: [0.1, 0, side * -1.05],
        });
        for (const sz of [0.34, -0.28]) {
          parts.push({
            geo: new THREE.CapsuleGeometry(s * 0.1, s * 0.1, 3, 8),
            color: dark,
            pos: [side * s * 0.31, s * 0.15, sz * s],
          });
        }
      }
      // 背脊鬃刺（只留两根，别盖住浅色鬃毛）
      for (let i = 0; i < 2; i += 1) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.1, s * 0.24, 5),
          color: dark,
          pos: [0, bodyY + s * 0.36, -s * 0.46 + i * s * 0.28],
          rot: [-0.45, 0, 0],
        });
      }
      // 额前灵角
      parts.push({
        geo: new THREE.ConeGeometry(s * 0.055, s * 0.2, 5),
        color: 0xffd27a,
        pos: [0, headY + hr * 0.9, headZ + s * 0.1],
        rot: [-0.3, 0, 0],
        glow: true,
      });
      bigEyes(parts, [0, headY, headZ], hr, { spread: 0.42, eye: 0.36, tilt: 0.34 });
      break;
    }

    // 藤甲兵：扁而宽的龟壳 + 三片大甲板，壳沿深色勾边
    case 'vinery': {
      const headY = s * 0.34;
      const headZ = s * 0.92;
      // 壳
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.8, 16, 10),
        color: dark,
        pos: [0, s * 0.42, -s * 0.06],
        scale: [1.02, 0.5, 1.1],
      });
      // 壳沿
      parts.push({
        geo: new THREE.CylinderGeometry(s * 0.83, s * 0.87, s * 0.18, 18),
        color: dark,
        pos: [0, s * 0.2, -s * 0.06],
      });
      // 三片大甲板沿脊线贴在壳面上（按壳的弧面求高度，不能埋进壳里）
      for (let i = 0; i < 3; i += 1) {
        const pz = s * (0.42 - i * 0.42);
        const py = s * 0.42 + s * 0.4 * Math.sqrt(Math.max(0, 1 - (pz / (s * 0.86)) ** 2)) + s * 0.01;
        parts.push({
          geo: new THREE.CylinderGeometry(s * 0.26, s * 0.28, s * 0.08, 6),
          color: light,
          pos: [0, py, pz],
        });
      }
      // 壳沿两侧的发光藤蔓
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.TorusGeometry(s * 0.78, s * 0.05, 6, 18),
          color: 0x8ef07a,
          pos: [0, s * 0.34, -s * 0.06],
          rot: [Math.PI / 2 - 0.12, 0, side * 0.2],
          glow: true,
        });
        parts.push({
          geo: new THREE.OctahedronGeometry(s * 0.13),
          color: 0x9be05a,
          pos: [side * s * 0.62, s * 0.48, s * 0.34],
          rot: [0.4, side * 0.5, 0],
          scale: [1, 1, 0.45],
          glow: true,
        });
      }
      // 头 + 浅色口鼻
      parts.push({ geo: new THREE.SphereGeometry(s * 0.32, 12, 9), color: main, pos: [0, headY, headZ] });
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.18, 10, 8),
        color: light,
        pos: [0, headY - s * 0.02, headZ + s * 0.22],
        scale: [1.15, 0.9, 0.9],
      });
      // 尾
      parts.push({
        geo: new THREE.ConeGeometry(s * 0.1, s * 0.3, 5),
        color: dark,
        pos: [0, s * 0.22, -s * 0.9],
        rot: [1.6, 0, 0],
      });
      // 四足
      for (const side of [-1, 1]) {
        for (const sz of [0.44, -0.42]) {
          parts.push({
            geo: new THREE.CapsuleGeometry(s * 0.11, s * 0.08, 3, 8),
            color: dark,
            pos: [side * s * 0.5, s * 0.13, sz * s],
          });
        }
      }
      bigEyes(parts, [0, headY, headZ], s * 0.32, { spread: 0.46, eye: 0.44, tilt: 0.4 });
      break;
    }

    // 潮涌虫：亮蓝甲虫，鞘翅分开、六足外撑
    case 'swarm': {
      const bodyY = s * 0.36;
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.58, 14, 10),
        color: main,
        pos: [0, bodyY, -s * 0.08],
        scale: [1.08, 0.8, 1.2],
      });
      // 鞘翅两片
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.52, 12, 9),
          color: main,
          pos: [side * s * 0.25, bodyY + s * 0.24, -s * 0.2],
          scale: [0.62, 0.5, 1.02],
        });
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.1, 8, 6),
          color: 0x9df0ff,
          pos: [side * s * 0.27, bodyY + s * 0.4, -s * 0.16],
          scale: [1, 0.5, 1.4],
          glow: true,
        });
        // 鞘翅纵纹
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.34, 10, 8),
          color: light,
          pos: [side * s * 0.24, bodyY + s * 0.29, -s * 0.24],
          scale: [0.24, 0.3, 0.94],
        });
      }
      // 腹部亮带
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.3, 10, 8),
        color: light,
        pos: [0, bodyY + s * 0.04, -s * 0.5],
        scale: [1, 0.7, 0.9],
      });
      const headY = bodyY + s * 0.1;
      parts.push({ geo: new THREE.SphereGeometry(s * 0.32, 12, 9), color: main, pos: [0, headY, s * 0.58] });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.CylinderGeometry(s * 0.035, s * 0.035, s * 0.4, 5),
          color: dark,
          pos: [side * s * 0.16, headY + s * 0.26, s * 0.66],
          rot: [0.5, 0, side * -0.6],
        });
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.075, 7, 6),
          color: 0xbdf6ff,
          pos: [side * s * 0.28, headY + s * 0.44, s * 0.76],
          glow: true,
        });
        for (const sz of [0.34, 0, -0.36]) {
          parts.push({
            geo: new THREE.CapsuleGeometry(s * 0.06, s * 0.32, 3, 6),
            color: dark,
            pos: [side * s * 0.5, s * 0.16, sz * s],
            rot: [0, 0, side * 0.9],
          });
        }
      }
      bigEyes(parts, [0, headY, s * 0.58], s * 0.32, { spread: 0.48, eye: 0.46, tilt: 0.42 });
      break;
    }

    // 自爆菇：紫色斑点蘑菇，脸长在菌柄上
    case 'bomber': {
      parts.push({
        geo: new THREE.CylinderGeometry(s * 0.27, s * 0.38, s * 0.6, 12),
        color: light,
        pos: [0, s * 0.3, 0],
      });
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.9, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        color: main,
        pos: [0, s * 0.56, 0],
        scale: [1, 0.8, 1],
      });
      parts.push({
        geo: new THREE.TorusGeometry(s * 0.82, s * 0.07, 6, 18),
        color: dark,
        pos: [0, s * 0.58, 0],
        rot: [Math.PI / 2, 0, 0],
      });
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const rr = s * 0.46;
        const yy = s * 0.56 + s * 0.72 * Math.sqrt(Math.max(0, 1 - (rr / (s * 0.9)) ** 2)) * 0.88;
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.15, 9, 7),
          color: 0xf6e8ff,
          pos: [Math.cos(a) * rr, yy, Math.sin(a) * rr],
          scale: [1, 0.5, 1],
        });
      }
      // 菌盖下的孢子光
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.13, 8, 6),
        color: 0xe4a6ff,
        pos: [0, s * 0.6, 0],
        glow: true,
      });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.15, 9, 7),
          color: dark,
          pos: [side * s * 0.24, s * 0.08, s * 0.05],
          scale: [1, 0.7, 1.2],
        });
        // 伞沿发光裂缝
        parts.push({
          geo: new THREE.BoxGeometry(s * 0.05, s * 0.1, s * 0.16),
          color: 0xd08aff,
          pos: [side * s * 0.5, s * 0.62, s * 0.34],
          rot: [0, 0, side * 0.4],
          glow: true,
        });
      }
      const faceY = s * 0.42;
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.22, 10, 8),
        color: light,
        pos: [0, faceY, s * 0.26],
        scale: [1, 1, 0.55],
      });
      bigEyes(parts, [0, faceY, s * 0.26], s * 0.22, { spread: 0.42, eye: 0.42, tilt: 0.2 });
      break;
    }

    // 浮翼妖：青色小蝙蝠，宽膜翼 + 尖耳
    case 'flyer': {
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.48, 14, 10),
        color: main,
        pos: [0, s * 0.38, -s * 0.06],
        scale: [0.95, 0.9, 1.06],
      });
      const headY = s * 0.58;
      const headZ = s * 0.3;
      parts.push({ geo: new THREE.SphereGeometry(s * 0.38, 14, 10), color: main, pos: [0, headY, headZ] });
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.16, 10, 8),
        color: light,
        pos: [0, headY - s * 0.06, headZ + s * 0.28],
        scale: [1.2, 0.8, 0.7],
      });
      for (const side of [-1, 1]) {
        // 翼面 / 指骨 / 爪都打进同一侧的子组，战斗逻辑按组扇动
        const wing: 'wingL' | 'wingR' = side < 0 ? 'wingL' : 'wingR';
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.66, 14, 8),
          color: main,
          pos: [side * s * 0.8, s * 0.42, s * 0.02],
          rot: [-0.08, 0, side * -0.14],
          scale: [1.02, 0.11, 0.86],
          part: wing,
        });
        // 翼面后缘加深，俯视能看出翅膀厚度
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.62, 12, 8),
          color: dark,
          pos: [side * s * 0.8, s * 0.38, -s * 0.06],
          rot: [-0.08, 0, side * -0.14],
          scale: [0.95, 0.1, 0.8],
          part: wing,
        });
        // 指骨：从肩部放射到翼尖，深色细棱
        for (let k = 0; k < 3; k += 1) {
          const len = s * (0.94 - k * 0.14);
          parts.push({
            geo: new THREE.CapsuleGeometry(s * 0.045, len, 3, 6),
            color: dark,
            pos: [side * (s * 0.3 + len * 0.46), s * 0.47, s * (0.3 - k * 0.3)],
            rot: [Math.PI / 2, 0, side * -Math.PI / 2],
            part: wing,
          });
        }
        // 翼尖小爪
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.06, s * 0.2, 5),
          color: 0xfff6e2,
          pos: [side * s * 1.34, s * 0.45, s * 0.16],
          rot: [0, 0, side * -1.9],
          part: wing,
        });
        // 大耳
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.17, s * 0.44, 6),
          color: dark,
          pos: [side * s * 0.23, headY + s * 0.34, headZ - s * 0.02],
          rot: [0, 0, side * -0.32],
        });
      }
      // 尾
      parts.push({
        geo: new THREE.ConeGeometry(s * 0.11, s * 0.55, 5),
        color: dark,
        pos: [0, s * 0.3, -s * 0.6],
        rot: [1.9, 0, 0],
      });
      bigEyes(parts, [0, headY, headZ], s * 0.38, { spread: 0.5, eye: 0.42, tilt: 0.42, pupil: 0x123040 });
      break;
    }

    // 咒术师：紫袍兜帽，法杖咒球 + 浮空符文
    case 'caster': {
      parts.push({
        geo: new THREE.ConeGeometry(s * 0.72, s * 1.5, 12),
        color: main,
        pos: [0, s * 0.74, 0],
      });
      parts.push({
        geo: new THREE.TorusGeometry(s * 0.34, s * 0.06, 6, 16),
        color: dark,
        pos: [0, s * 1.16, s * 0.02],
        rot: [Math.PI / 2, 0, 0],
      });
      // 兜帽（向后压，露出脸）
      parts.push({
        geo: new THREE.ConeGeometry(s * 0.4, s * 0.56, 10),
        color: dark,
        pos: [0, s * 1.62, -s * 0.12],
        rot: [0.34, 0, 0],
      });
      const faceY = s * 1.36;
      const faceZ = s * 0.18;
      parts.push({ geo: new THREE.SphereGeometry(s * 0.24, 12, 9), color: light, pos: [0, faceY, faceZ] });
      bigEyes(parts, [0, faceY, faceZ], s * 0.24, { spread: 0.42, eye: 0.4, tilt: 0.3, pupil: 0x3a2a10 });
      // 法杖
      parts.push({
        geo: new THREE.CylinderGeometry(s * 0.06, s * 0.06, s * 1.6, 6),
        color: 0x4a3258,
        pos: [s * 0.66, s * 0.82, s * 0.22],
      });
      parts.push({
        geo: new THREE.IcosahedronGeometry(s * 0.18, 0),
        color: 0xd6a6ff,
        pos: [s * 0.66, s * 1.68, s * 0.22],
        glow: true,
      });
      // 浮空符文
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        parts.push({
          geo: new THREE.OctahedronGeometry(s * 0.12),
          color: 0xc48cff,
          pos: [Math.cos(a) * s * 0.8, s * (0.95 + i * 0.26), Math.sin(a) * s * 0.8],
          rot: [i * 0.5, i * 0.7, 0],
          glow: true,
          part: 'runes',
        });
      }
      // 袍袖
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.15, s * 0.36, 7),
          color: main,
          pos: [side * s * 0.4, s * 0.94, s * 0.22],
          rot: [0.9, 0, side * 0.5],
        });
      }
      break;
    }

    // 腐岩巨像：岩块巨人，胸口熔火裂缝 + 巨拳
    case 'bossStomp': {
      parts.push({
        geo: new THREE.DodecahedronGeometry(s * 0.86, 0),
        color: main,
        pos: [0, s * 0.98, 0],
        scale: [1.2, 1.02, 1],
      });
      // 胸腹岩板
      for (let i = 0; i < 3; i += 1) {
        parts.push({
          geo: new THREE.BoxGeometry(s * (0.6 - i * 0.1), s * 0.16, s * 0.2),
          color: light,
          pos: [0, s * (1.3 - i * 0.26), s * 0.6 - i * 0.02],
          rot: [0.12, 0, 0],
        });
      }
      const headY = s * 1.78;
      parts.push({
        geo: new THREE.DodecahedronGeometry(s * 0.46, 0),
        color: dark,
        pos: [0, headY, s * 0.12],
        scale: [1.05, 0.95, 1],
      });
      parts.push({
        geo: new THREE.BoxGeometry(s * 0.5, s * 0.14, s * 0.3),
        color: 0x6a4226,
        pos: [0, headY - s * 0.34, s * 0.36],
      });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.DodecahedronGeometry(s * 0.36, 0),
          color: light,
          pos: [side * s * 0.78, s * 1.5, -s * 0.02],
        });
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.15, s * 0.5, 6),
          color: light,
          pos: [side * s * 0.24, headY + s * 0.34, s * 0.06],
          rot: [0, 0, side * -0.3],
        });
        parts.push({
          geo: new THREE.CapsuleGeometry(s * 0.2, s * 0.5, 3, 10),
          color: main,
          pos: [side * s * 0.9, s * 0.88, s * 0.08],
        });
        parts.push({
          geo: new THREE.DodecahedronGeometry(s * 0.32, 0),
          color: dark,
          pos: [side * s * 0.94, s * 0.42, s * 0.14],
        });
        parts.push({
          geo: new THREE.CapsuleGeometry(s * 0.22, s * 0.26, 3, 10),
          color: dark,
          pos: [side * s * 0.4, s * 0.3, 0],
        });
        // 眼光 + 熔火裂纹
        parts.push({
          geo: new THREE.SphereGeometry(s * 0.1, 8, 6),
          color: 0xffd27a,
          pos: [side * s * 0.19, headY + s * 0.04, s * 0.42],
          glow: true,
        });
        parts.push({
          geo: new THREE.BoxGeometry(s * 0.07, s * 0.4, s * 0.05),
          color: 0xff7a20,
          pos: [side * s * 0.36, s * 1.16, s * 0.6],
          rot: [0, 0, side * 0.5],
          glow: true,
        });
      }
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.22, 10, 8),
        color: 0xffa03c,
        pos: [0, s * 1.02, s * 0.68],
        glow: true,
      });
      break;
    }

    // 深渊巨喙：巨鸟，大喙 + 发光口环，召唤小怪
    case 'bossSummon': {
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.86, 16, 12),
        color: main,
        pos: [0, s * 0.98, -s * 0.16],
        scale: [1.04, 0.92, 1.16],
      });
      const headY = s * 1.3;
      const headZ = s * 0.62;
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.58, 14, 10),
        color: dark,
        pos: [0, headY, headZ],
        scale: [1, 0.95, 1],
      });
      // 上下喙
      parts.push({
        geo: new THREE.ConeGeometry(s * 0.34, s * 0.95, 7),
        color: light,
        pos: [0, headY - s * 0.02, headZ + s * 0.62],
        rot: [Math.PI / 2, 0, 0],
      });
      parts.push({
        geo: new THREE.ConeGeometry(s * 0.26, s * 0.66, 6),
        color: 0xe8eef8,
        pos: [0, headY - s * 0.24, headZ + s * 0.44],
        rot: [Math.PI / 2 - 0.1, 0, 0],
      });
      parts.push({
        geo: new THREE.TorusGeometry(s * 0.33, s * 0.055, 6, 18),
        color: 0xffb45a,
        pos: [0, headY - s * 0.05, headZ + s * 0.34],
        glow: true,
      });
      // 冠羽
      for (let i = 0; i < 3; i += 1) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.1, s * 0.48 - i * s * 0.08, 5),
          color: 0x6a7ea6,
          pos: [(i - 1) * s * 0.16, headY + s * 0.5, headZ - s * 0.18],
          rot: [-0.34, 0, (1 - i) * 0.22],
          glow: i === 1,
        });
      }
      for (const side of [-1, 1]) {
        // 膜翼
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.4, s * 1.15, 4),
          color: dark,
          pos: [side * s * 0.98, s * 1.15, -s * 0.5],
          rot: [0, 0, side * -1.05],
          scale: [1, 1, 0.4],
        });
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.44, s * 1.05, 4),
          color: main,
          pos: [side * s * 0.94, s * 1.12, -s * 0.46],
          rot: [0, 0, side * -1.02],
          scale: [1, 1, 0.18],
        });
        // 爪
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.16, s * 0.6, 5),
          color: 0x8a9ec2,
          pos: [side * s * 0.46, s * 0.16, -s * 0.2],
          rot: [0.12, 0, side * 0.22],
        });
      }
      bigEyes(parts, [0, headY, headZ], s * 0.56, { spread: 0.5, eye: 0.34, tilt: 0.42, pupil: 0x2a1208 });
      break;
    }

    // 霜蚀女皇：冰晶长裙 + 王冠 + 环绕浮冰
    case 'bossFrost': {
      parts.push({
        geo: new THREE.ConeGeometry(s * 0.58, s * 1.5, 8),
        color: main,
        pos: [0, s * 0.75, 0],
      });
      parts.push({
        geo: new THREE.TorusGeometry(s * 0.46, s * 0.1, 7, 18),
        color: light,
        pos: [0, s * 0.3, 0],
        rot: [Math.PI / 2, 0, 0],
      });
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.32, 14, 10),
        color: main,
        pos: [0, s * 1.28, 0],
        scale: [1, 0.9, 1],
      });
      // 披肩：一圈浅色领甲，肩头立冰晶
      parts.push({
        geo: new THREE.TorusGeometry(s * 0.34, s * 0.1, 6, 16),
        color: light,
        pos: [0, s * 1.42, 0],
        rot: [Math.PI / 2 - 0.18, 0, 0],
      });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.OctahedronGeometry(s * 0.24),
          color: light,
          pos: [side * s * 0.42, s * 1.4, 0],
          scale: [1, 0.8, 0.9],
        });
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.1, s * 0.34, 5),
          color: 0xeafcff,
          pos: [side * s * 0.44, s * 1.62, 0],
          rot: [0, 0, side * -0.4],
          glow: true,
        });
      }
      const headY = s * 1.92;
      parts.push({ geo: new THREE.SphereGeometry(s * 0.3, 14, 10), color: light, pos: [0, headY, s * 0.04] });
      // 王冠
      parts.push({
        geo: new THREE.CylinderGeometry(s * 0.24, s * 0.26, s * 0.1, 12),
        color: 0xeafcff,
        pos: [0, headY + s * 0.28, s * 0.02],
        glow: true,
      });
      parts.push({
        geo: new THREE.ConeGeometry(s * 0.1, s * 0.42, 5),
        color: 0xeafcff,
        pos: [0, headY + s * 0.52, s * 0.02],
        glow: true,
      });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.08, s * 0.3, 5),
          color: 0xeafcff,
          pos: [side * s * 0.17, headY + s * 0.46, s * 0.02],
          rot: [0, 0, side * -0.36],
          glow: true,
        });
        // 手臂 + 冰晶
        parts.push({
          geo: new THREE.CapsuleGeometry(s * 0.1, s * 0.4, 3, 8),
          color: light,
          pos: [side * s * 0.46, s * 1.24, s * 0.16],
          rot: [0, 0, side * 0.72],
        });
        parts.push({
          geo: new THREE.OctahedronGeometry(s * 0.16),
          color: 0xeafcff,
          pos: [side * s * 0.64, s * 1.02, s * 0.2],
          glow: true,
        });
      }
      // 环绕浮冰
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + 0.6;
        parts.push({
          geo: new THREE.OctahedronGeometry(s * 0.15),
          color: 0xd6f2ff,
          pos: [Math.cos(a) * s * 0.95, s * (0.7 + (i % 2) * 0.5), Math.sin(a) * s * 0.95],
          rot: [i * 0.4, i * 0.6, 0],
          glow: true,
        });
      }
      bigEyes(parts, [0, headY, s * 0.04], s * 0.3, { spread: 0.44, eye: 0.4, tilt: 0.42, pupil: 0x2a5a8a });
      break;
    }

    // 熔核暴君：熔岩巨躯 + 胸口熔核 + 弯角
    case 'bossMagma': {
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.86, 16, 12),
        color: main,
        pos: [0, s * 1.0, 0],
        scale: [1.18, 1.0, 1],
      });
      const headY = s * 1.92;
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.42, 14, 10),
        color: dark,
        pos: [0, headY, s * 0.1],
        scale: [1.05, 0.92, 1],
      });
      // 熔核 + 裂纹
      parts.push({
        geo: new THREE.SphereGeometry(s * 0.3, 12, 9),
        color: 0xffb038,
        pos: [0, s * 1.05, s * 0.66],
        glow: true,
      });
      for (const side of [-1, 1]) {
        parts.push({
          geo: new THREE.BoxGeometry(s * 0.09, s * 0.46, s * 0.05),
          color: 0xff7a20,
          pos: [side * s * 0.42, s * 1.28, s * 0.56],
          rot: [0, 0, side * 0.5],
          glow: true,
        });
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.12, s * 0.6, 6),
          color: 0x3a2418,
          pos: [side * s * 0.3, headY + s * 0.28, s * 0.06],
          rot: [0, 0, side * -0.5],
        });
        parts.push({
          geo: new THREE.DodecahedronGeometry(s * 0.34, 0),
          color: dark,
          pos: [side * s * 0.9, s * 1.34, 0],
        });
        parts.push({
          geo: new THREE.CapsuleGeometry(s * 0.19, s * 0.46, 3, 10),
          color: main,
          pos: [side * s * 0.94, s * 0.9, s * 0.06],
        });
        parts.push({
          geo: new THREE.DodecahedronGeometry(s * 0.3, 0),
          color: 0x2a1a12,
          pos: [side * s * 0.98, s * 0.42, s * 0.1],
        });
        parts.push({
          geo: new THREE.CapsuleGeometry(s * 0.23, s * 0.24, 3, 10),
          color: dark,
          pos: [side * s * 0.42, s * 0.3, 0],
        });
        parts.push({
          geo: new THREE.ConeGeometry(s * 0.13, s * 0.44, 5),
          color: 0xff8a30,
          pos: [side * s * 0.34, s * 1.76, -s * 0.58],
          rot: [-0.5, 0, 0],
          glow: true,
        });
      }
      bigEyes(parts, [0, headY, s * 0.1], s * 0.42, { spread: 0.44, eye: 0.38, tilt: 0.42, pupil: 0x2a0c04 });
      break;
    }
  }

  // 外壳 root 只管位置 / 朝向 / 缩放；走路起伏、摇摆、压扁都作用在 rig 上，
  // 这样挂在 root 上的血条不会被怪物的摇摆带着一起晃。
  const rig = bakeParts(parts, registry, Math.min(0.062, Math.max(0.016, s * 0.042)));
  rig.name = 'rig';
  const root = new THREE.Group();
  root.add(rig);
  root.userData.footprint = rig.userData.footprint;
  return root;
}

/** 生命指示：怪物头顶的小血条用两个小平面表示，随血量缩放 */
export function buildHealthBar(registry: Registry): { root: THREE.Group; fill: THREE.Mesh } {
  const root = new THREE.Group();
  const bgMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0x10141c, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  const bg = new THREE.Mesh(registry.track(new THREE.PlaneGeometry(1, 0.1)), bgMat);
  root.add(bg);
  const fillMat = registry.track(
    new THREE.MeshBasicMaterial({ color: 0xff5d5d, transparent: true, opacity: 0.95, depthWrite: false }),
  );
  const fill = new THREE.Mesh(registry.track(new THREE.PlaneGeometry(1, 0.08)), fillMat);
  fill.position.z = 0.01;
  root.add(fill);
  return { root, fill };
}
